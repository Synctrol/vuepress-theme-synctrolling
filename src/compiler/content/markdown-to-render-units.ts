import MarkdownIt from 'markdown-it'
import type { StateBlock, Token } from 'markdown-it'
import { fail } from '../diagnostics.js'
import type {
  ComponentProps,
  InlineUnit,
  RenderUnit,
} from '../../shared/render-unit.js'
import { COMPONENT_PROP_SPECS, COMPONENT_STRUCTURE_SPECS } from './component-schema.js'
import { isSafeLinkHref } from '../../shared/url-policy.js'

export const CONTENT_COMPONENTS = new Set([
  'Button',
  'ButtonGroup',
  'Box',
  'Notice',
  'Accordion',
  'Divider',
  'Figure',
  'TabView',
  'TabPanel',
  'AlbumTracklist',
  'AlbumCredit',
  'GiftItem',
  'OnlinePlayer',
])

const COMPONENT_NAME = /^[A-Z][A-Za-z0-9]*$/

function diagnostic(
  code: string,
  message: string,
  path: string | undefined,
): never {
  fail({
    severity: 'error',
    code,
    message,
    ...(path === undefined ? {} : { path }),
  })
}

export interface RawAttribute {
  name: string
  value: string | true
}

function parseRawAttributes(raw: string): RawAttribute[] {
  const attributes: RawAttribute[] = []
  const attrPattern =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const match of raw.matchAll(attrPattern)) {
    const name = match[1]
    if (name === undefined || name.length === 0) continue
    const value = match[2] ?? match[3] ?? match[4]
    attributes.push({ name, value: value === undefined ? true : value })
  }
  return attributes
}

export function parseAttributes(raw: string): ComponentProps {
  const entries = parseRawAttributes(raw).map((attr) => [
    attr.name,
    attr.value,
  ])
  return Object.fromEntries(entries) as ComponentProps
}

type TagChunk =
  | { kind: 'text'; text: string }
  | { kind: 'comment' }
  | { kind: 'close'; name: string }
  | { kind: 'open' | 'selfclose'; name: string; attributes: RawAttribute[] }

const CLOSE_TAG_RE = /^<\/\s*([A-Za-z][\w.-]*)\s*>/
const OPEN_TAG_RE = /^<([A-Za-z][\w.-]*)(?=[\s/>])/

const MAX_PARSE_DEPTH = 16

function isEscapedBacktick(text: string, index: number): boolean {
  let count = 0
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) {
    count += 1
  }
  return count % 2 === 1
}

function backtickRunLength(text: string, index: number): number {
  let end = index
  while (end < text.length && text[end] === '`') end += 1
  return end - index
}

function findClosingBacktickRun(
  text: string,
  from: number,
  ticks: number,
): { start: number; end: number } | null {
  let cursor = from
  while (cursor < text.length) {
    const found = text.indexOf('`', cursor)
    if (found === -1) return null
    const length = backtickRunLength(text, found)
    if (length === ticks) {
      return { start: found, end: found + length }
    }
    cursor = found + length
  }
  return null
}

interface InlineCodeScanResult {
  ticks: number | null
  opensCommentBlock: boolean
}

function isTagStartAt(line: string, index: number): boolean {
  if (line[index] !== '<') return false
  const rest = line.slice(index)
  if (/^<\/[A-Za-z][\w.-]*(?:[ \t>]|$)/.test(rest)) return true
  if (/^<[A-Za-z][\w.-]*(?:[ \t/>]|$)/.test(rest)) return true
  if (/^<[!?][A-Za-z]/.test(rest)) return true
  return false
}

function scanInlineCodeLine(
  line: string,
  openTicks: number | null,
  options: { canContinueAcrossLines: (ticks: number) => boolean },
): InlineCodeScanResult {
  let index = 0
  let ticks = openTicks
  if (ticks !== null) {
    const close = findClosingBacktickRun(line, 0, ticks)
    if (close === null) {
      return { ticks, opensCommentBlock: false }
    }
    index = close.end
    ticks = null
  }
  while (index < line.length) {
    const char = line[index]!
    if (char === '`') {
      if (isEscapedBacktick(line, index)) {
        index += 1
        continue
      }
      const run = backtickRunLength(line, index)
      const close = findClosingBacktickRun(line, index + run, run)
      if (close !== null) {
        index = close.end
        continue
      }
      if (options.canContinueAcrossLines(run)) {
        return { ticks: run, opensCommentBlock: false }
      }
      index += run
      continue
    }
    if (line.startsWith('<!--', index)) {
      const end = line.indexOf('-->', index + 4)
      if (end === -1) {
        return { ticks: null, opensCommentBlock: true }
      }
      index = end + 3
      continue
    }
    if (char === '<' && isTagStartAt(line, index)) {
      let cursor = index + 1
      let quote: '"' | "'" | null = null
      let closed = false
      while (cursor < line.length) {
        const current = line[cursor]!
        if (quote !== null) {
          if (current === quote) quote = null
          cursor += 1
          continue
        }
        if (current === '"' || current === "'") {
          quote = current
          cursor += 1
          continue
        }
        if (current === '>') {
          closed = true
          cursor += 1
          break
        }
        cursor += 1
      }
      if (closed) {
        index = cursor
        continue
      }
      if (
        line.slice(0, index).trim().length === 0 &&
        COMPONENT_CANDIDATE_RE.test(line.slice(index))
      ) {
        index = line.length
        continue
      }
      index += 1
      continue
    }
    index += 1
  }
  return { ticks, opensCommentBlock: false }
}

function isAtxHeadingText(text: string): boolean {
  return /^#{1,6}(?:[ \t]|$)/.test(text)
}

function isThematicBreakText(text: string): boolean {
  return (
    /^(?:\*[ \t]*){3,}$/.test(text) ||
    /^(?:-[ \t]*){3,}$/.test(text) ||
    /^(?:_[ \t]*){3,}$/.test(text)
  )
}

function isSetextUnderlineText(text: string): boolean {
  return /^(?:=+|-+)[ \t]*$/.test(text)
}

function isParagraphInterruptingListText(text: string): boolean {
  return (
    /^[-*+][ \t]+\S/.test(text) ||
    /^0{0,8}1[.)][ \t]+\S/.test(text)
  )
}

type ContainerLayer =
  | { kind: 'blockquote' }
  | { kind: 'list'; contentIndent: number }

interface ParagraphContainer {
  layers: readonly ContainerLayer[]
}

interface ParsedParagraphContainer {
  container: ParagraphContainer
  content: string
}

interface ResolvedContainerLine {
  contentLine: string
  relativeIndent: number
  lazy: boolean
  nested: boolean
}

function consumeBlockquoteMarker(text: string): string | null {
  const match = /^( {0,3})>(?:[ \t])?/.exec(text)
  if (match === null) return null
  return text.slice(match[0].length)
}

function consumeListMarker(
  text: string,
): { contentIndent: number; content: string } | null {
  const match = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+)(.*)$/.exec(text)
  if (match === null) return null
  if (match[4]!.trim().length === 0) return null
  const markerIndent = match[1]!.length
  const markerWidth = match[2]!.length
  const spacing = match[3]!
  let spacingWidth = 0
  for (const char of spacing) {
    spacingWidth += char === '\t' ? 4 - (spacingWidth % 4) : 1
  }
  const effectiveSpacing = spacingWidth >= 5 ? 1 : spacingWidth
  return {
    contentIndent: markerIndent + markerWidth + effectiveSpacing,
    content: dedentRawLine(spacing, effectiveSpacing) + match[4]!,
  }
}

function parseParagraphContainer(line: string): ParsedParagraphContainer {
  const layers: ContainerLayer[] = []
  let content = line
  for (let depth = 0; depth < 64; depth += 1) {
    const afterQuote = consumeBlockquoteMarker(content)
    if (afterQuote !== null) {
      layers.push({ kind: 'blockquote' })
      content = afterQuote
      continue
    }
    const list = consumeListMarker(content)
    if (list !== null) {
      layers.push({ kind: 'list', contentIndent: list.contentIndent })
      content = list.content
      continue
    }
    break
  }
  return { container: { layers }, content }
}

function resolveContainerLine(
  line: string,
  topIndent: number | undefined,
  container: ParagraphContainer,
): ResolvedContainerLine {
  let contentLine = line
  let lazy = false
  for (const layer of container.layers) {
    if (layer.kind === 'blockquote') {
      const afterQuote = consumeBlockquoteMarker(contentLine)
      if (afterQuote === null) {
        lazy = true
        break
      }
      contentLine = afterQuote
      continue
    }
    const indent = countIndent(contentLine).indent
    if (indent >= layer.contentIndent) {
      contentLine = dedentRawLine(contentLine, layer.contentIndent)
    } else {
      lazy = true
      break
    }
  }
  const nested = consumeBlockquoteMarker(contentLine) !== null
  const rawIndent = countIndent(contentLine).indent
  const relativeIndent =
    topIndent === undefined ? rawIndent : rawIndent - topIndent
  return { contentLine, relativeIndent, lazy, nested }
}

interface ParagraphStartResolution {
  container: ParagraphContainer
  contentLine: string
  relativeIndent: number
}

function resolveParagraphStart(
  line: string,
  topIndent: number | undefined,
  active: ParagraphContainer,
): ParagraphStartResolution {
  let contentLine = line
  let matchedAll = true
  for (const layer of active.layers) {
    if (layer.kind === 'blockquote') {
      const afterQuote = consumeBlockquoteMarker(contentLine)
      if (afterQuote === null) {
        matchedAll = false
        break
      }
      contentLine = afterQuote
      continue
    }
    const indent = countIndent(contentLine).indent
    if (indent >= layer.contentIndent) {
      contentLine = dedentRawLine(contentLine, layer.contentIndent)
    } else {
      matchedAll = false
      break
    }
  }
  if (matchedAll) {
    const extra = parseParagraphContainer(contentLine)
    const content = extra.content
    const rawIndent = countIndent(content).indent
    return {
      container: {
        layers: [...active.layers, ...extra.container.layers],
      },
      contentLine: content,
      relativeIndent:
        topIndent === undefined ? rawIndent : rawIndent - topIndent,
    }
  }
  const parsed = parseParagraphContainer(line)
  const rawIndent = countIndent(parsed.content).indent
  return {
    container: parsed.container,
    contentLine: parsed.content,
    relativeIndent:
      topIndent === undefined ? rawIndent : rawIndent - topIndent,
  }
}

function isInlineCodeBlockBoundary(
  line: string,
  relativeIndent: number,
  options: { allowSetext?: boolean } = {},
): boolean {
  if (line.trim().length === 0) return true
  if (relativeIndent > 3) return false
  const trimmed = line.trimStart()
  if (FENCE_OPEN_RE.exec(trimmed) !== null) return true
  if (trimmed.startsWith('<!--')) return true
  if (isAtxHeadingText(trimmed)) return true
  if ((options.allowSetext ?? true) && isSetextUnderlineText(trimmed)) {
    return true
  }
  if (/^>/.test(trimmed)) return true
  if (isParagraphInterruptingListText(trimmed)) return true
  if (isThematicBreakText(trimmed)) return true
  return false
}

function hasClosingBacktickBeforeBlockEnd(
  rawLines: readonly string[],
  fromIndex: number,
  ticks: number,
  topIndent: number | undefined,
  container: ParagraphContainer,
): boolean {
  for (let index = fromIndex; index < rawLines.length; index += 1) {
    const line = rawLines[index]!
    const resolved = resolveContainerLine(line, topIndent, container)
    if (resolved.nested) return false
    if (resolved.contentLine.trim().length === 0) return false
    if (
      isInlineCodeBlockBoundary(
        resolved.contentLine,
        resolved.relativeIndent,
        { allowSetext: !resolved.lazy },
      )
    ) {
      return false
    }
    if (findClosingBacktickRun(resolved.contentLine, 0, ticks) !== null) {
      return true
    }
  }
  return false
}

function splitHtmlChunks(
  source: string,
  path: string | undefined,
  options: { lenient?: boolean; skipInlineCode?: boolean } = {},
): TagChunk[] {
  const chunks: TagChunk[] = []
  let index = 0
  let textStart = 0
  let guard = 0

  const flushText = (end: number): void => {
    if (end > textStart) {
      chunks.push({ kind: 'text', text: source.slice(textStart, end) })
    }
  }

  while (index < source.length) {
    guard += 1
    if (guard > source.length * 2 + 16) {
      diagnostic(
        'MALFORMED_HTML',
        'HTML parsing made no progress while scanning content Markdown',
        path,
      )
    }
    const lt = source.indexOf('<', index)
    if (options.skipInlineCode === true) {
      let backtick = source.indexOf('`', index)
      while (backtick !== -1 && isEscapedBacktick(source, backtick)) {
        backtick = source.indexOf('`', backtick + 1)
      }
      if (backtick !== -1 && (lt === -1 || backtick < lt)) {
        const run = backtickRunLength(source, backtick)
        const close = findClosingBacktickRun(source, backtick + run, run)
        index = close === null ? backtick + run : close.end
        continue
      }
    }
    if (lt === -1) break

    if (source.startsWith('<!--', lt)) {
      const commentEnd = source.indexOf('-->', lt + 4)
      if (commentEnd === -1) {
        if (options.lenient) {
          index = lt + 1
          continue
        }
        diagnostic(
          'MALFORMED_HTML',
          'Unterminated HTML comment in content Markdown',
          path,
        )
      }
      flushText(lt)
      chunks.push({ kind: 'comment' })
      index = commentEnd + 3
      textStart = index
      continue
    }

    if (
      source.startsWith('<!', lt) ||
      source.startsWith('<?', lt)
    ) {
      const end = source.indexOf('>', lt + 2)
      const snippet = source.slice(lt, end === -1 ? lt + 24 : end + 1)
      diagnostic(
        'RAW_HTML_NOT_ALLOWED',
        `Raw HTML declaration or processing instruction is not allowed in content Markdown: ${snippet}`,
        path,
      )
    }

    if (source.startsWith('</', lt)) {
      const closeMatch = CLOSE_TAG_RE.exec(source.slice(lt))
      if (closeMatch === null) {
        if (options.lenient) {
          index = lt + 1
          continue
        }
        diagnostic(
          'MALFORMED_HTML',
          `Malformed closing tag near ${JSON.stringify(source.slice(lt, lt + 24))}`,
          path,
        )
      }
      flushText(lt)
      chunks.push({ kind: 'close', name: closeMatch[1]! })
      index = lt + closeMatch[0].length
      textStart = index
      continue
    }

    const openMatch = OPEN_TAG_RE.exec(source.slice(lt))
    if (openMatch === null) {
      const rest = source.slice(lt)
      // Angle-bracket autolinks and email-like text are Markdown inline
      // constructs, not component/HTML tags.
      if (
        options.lenient === true ||
        /^<[A-Za-z][\w.-]*[:@]/.test(rest) ||
        (/^<[^\s<>]+>/.test(rest) && /[@:]/.test(rest.slice(1, rest.indexOf('>')))) ||
        !/^<[A-Za-z]/.test(rest)
      ) {
        index = lt + 1
        continue
      }
      diagnostic(
        'MALFORMED_HTML',
        `Malformed HTML tag near ${JSON.stringify(rest.slice(0, 24))}`,
        path,
      )
    }

    let cursor = lt + openMatch[0].length
    let quote: '"' | "'" | null = null
    let tagEnd = -1
    while (cursor < source.length) {
      const char = source[cursor]!
      if (quote !== null) {
        if (char === quote) quote = null
        cursor += 1
        continue
      }
      if (char === '"' || char === "'") {
        quote = char
        cursor += 1
        continue
      }
      if (char === '>') {
        tagEnd = cursor
        break
      }
      if (char === '<') break
      cursor += 1
    }
    if (tagEnd === -1) {
      if (options.lenient) {
        index = lt + 1
        continue
      }
      diagnostic(
        'MALFORMED_HTML',
        `Unterminated HTML tag <${openMatch[1]}> in content Markdown`,
        path,
      )
    }

    flushText(lt)
    const name = openMatch[1]!
    let rawAttrs = source.slice(lt + openMatch[0].length, tagEnd)
    const trimmed = rawAttrs.trimEnd()
    let selfClosing = false
    if (trimmed.endsWith('/')) {
      selfClosing = true
      rawAttrs = trimmed.slice(0, -1)
    }
    chunks.push({
      kind: selfClosing ? 'selfclose' : 'open',
      name,
      attributes: parseRawAttributes(rawAttrs),
    })
    index = tagEnd + 1
    textStart = index
  }

  flushText(source.length)
  return chunks
}

type NamedTagChunk = Extract<TagChunk, { name: string }>

function parseComponentTagLine(
  line: string,
  path: string | undefined,
  options: { lenient?: boolean } = {},
): NamedTagChunk[] | null {
  if (!line.trimStart().startsWith('<')) return null
  const chunks = splitHtmlChunks(line, path, {
    ...options,
    skipInlineCode: true,
  })
  const componentChunks: NamedTagChunk[] = []
  let hasComponent = false
  for (const chunk of chunks) {
    if (chunk.kind === 'text') {
      if ((chunk.text ?? '').trim().length > 0) return null
      continue
    }
    if (chunk.kind === 'comment') continue
    if (chunk.name === undefined || !COMPONENT_NAME.test(chunk.name)) {
      return null
    }
    hasComponent = true
    componentChunks.push(chunk)
  }
  return hasComponent ? componentChunks : null
}

function canonicalPropName(
  rawName: string,
  component: string,
  path: string | undefined,
): { key: string; dynamic: boolean } {
  let dynamic = false
  let name = rawName
  if (name.startsWith(':')) {
    dynamic = true
    name = name.slice(1)
  } else if (name.startsWith('v-bind:')) {
    dynamic = true
    name = name.slice('v-bind:'.length)
  }
  if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(name)) {
    diagnostic(
      'INVALID_COMPONENT_PROP',
      `Invalid prop name "${rawName}" on <${component}>`,
      path,
    )
  }
  const key = name.replace(/-([A-Za-z0-9])/g, (_match, char: string) =>
    char.toUpperCase(),
  )
  return { key, dynamic }
}

function normalizeComponentProps(
  name: string,
  rawAttributes: readonly RawAttribute[],
  path: string | undefined,
): ComponentProps {
  const specs = COMPONENT_PROP_SPECS[name]
  if (specs === undefined) {
    return Object.fromEntries(
      rawAttributes.map((attr) => [attr.name, attr.value]),
    ) as ComponentProps
  }
  const entries: Array<[string, string | boolean]> = []
  const seen = new Set<string>()
  for (const attribute of rawAttributes) {
    const { key, dynamic } = canonicalPropName(attribute.name, name, path)
    if (seen.has(key)) {
      diagnostic(
        'DUPLICATE_COMPONENT_PROP',
        `Duplicate prop "${key}" on <${name}>`,
        path,
      )
    }
    seen.add(key)
    const spec = Object.hasOwn(specs, key) ? specs[key] : undefined
    if (spec === undefined) {
      diagnostic(
        'UNKNOWN_COMPONENT_PROP',
        `Unknown prop "${key}" on <${name}>; allowed props: ${
          Object.keys(specs).join(', ') || '(none)'
        }`,
        path,
      )
    }
    const rawValue = attribute.value
    if (spec.type === 'boolean') {
      if (dynamic) {
        if (rawValue === true) {
          diagnostic(
            'INVALID_COMPONENT_PROP',
            `Dynamic prop "${attribute.name}" on <${name}> requires an explicit true or false value`,
            path,
          )
        }
        const expression = String(rawValue).trim()
        if (expression !== 'true' && expression !== 'false') {
          diagnostic(
            'INVALID_COMPONENT_PROP',
            `Dynamic prop "${attribute.name}" on <${name}> must be true or false`,
            path,
          )
        }
        entries.push([key, expression === 'true'])
        continue
      }
      if (rawValue === true) {
        entries.push([key, true])
        continue
      }
      if (typeof rawValue !== 'string') {
        diagnostic(
          'INVALID_COMPONENT_PROP',
          `Invalid boolean value for prop "${key}" on <${name}>; expected true or false`,
          path,
        )
      }
      const literal = rawValue.trim()
      if (literal !== 'true' && literal !== 'false') {
        diagnostic(
          'INVALID_COMPONENT_PROP',
          `Invalid boolean value "${rawValue}" for prop "${key}" on <${name}>; expected true or false`,
          path,
        )
      }
      entries.push([key, literal === 'true'])
      continue
    }
    if (dynamic) {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Dynamic prop "${attribute.name}" on <${name}> is only supported for boolean props`,
        path,
      )
    }
    if (rawValue === true || typeof rawValue !== 'string') {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Prop "${key}" on <${name}> requires a string value`,
        path,
      )
    }
    if (spec.type === 'enum') {
      if (!spec.values.includes(rawValue)) {
        diagnostic(
          'INVALID_COMPONENT_PROP',
          `Invalid value "${rawValue}" for prop "${key}" on <${name}>; expected one of ${spec.values.join(', ')}`,
          path,
        )
      }
      entries.push([key, rawValue])
      continue
    }
    if (spec.type === 'link' || spec.type === 'asset') {
      if ((spec.nonEmpty || spec.required) && rawValue.trim().length === 0) {
        diagnostic(
          'INVALID_COMPONENT_PROP',
          `Prop "${key}" on <${name}> must be a non-empty string`,
          path,
        )
      }
      if (!isSafeLinkHref(rawValue)) {
        diagnostic(
          'UNSAFE_LINK_URL',
          `Unsafe or empty URL "${rawValue}" for prop "${key}" on <${name}>`,
          path,
        )
      }
      entries.push([key, rawValue])
      continue
    }
    if ((spec.nonEmpty || spec.required) && rawValue.trim().length === 0) {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Prop "${key}" on <${name}> must be a non-empty string`,
        path,
      )
    }
    entries.push([key, rawValue])
  }
  for (const [key, spec] of Object.entries(specs)) {
    if ('required' in spec && spec.required && !seen.has(key)) {
      diagnostic(
        'MISSING_COMPONENT_PROP',
        `Missing required prop "${key}" on <${name}>`,
        path,
      )
    }
  }
  return Object.fromEntries(entries) as ComponentProps
}

function validateComponentStructure(
  name: string,
  parentComponent: string | undefined,
  isInline: boolean,
  path: string | undefined,
): void {
  const structure = COMPONENT_STRUCTURE_SPECS[name]
  if (structure === undefined) return
  if (
    structure.placement !== 'both' &&
    structure.placement !== (isInline ? 'inline' : 'block')
  ) {
    diagnostic(
      'INVALID_COMPONENT_PLACEMENT',
      `<${name}> must be used as a ${structure.placement} component`,
      path,
    )
  }
  if (
    structure.allowedParents !== undefined &&
    (parentComponent === undefined ||
      !structure.allowedParents.includes(parentComponent))
  ) {
    diagnostic(
      'INVALID_COMPONENT_PLACEMENT',
      `<${name}> must be placed inside <${structure.allowedParents.join('> or <')}>`,
      path,
    )
  }
  if (
    structure.allowedChildren !== undefined &&
    parentComponent !== undefined &&
    !structure.allowedChildren.includes(parentComponent)
  ) {
    // The parent's child check handles the parent side; this branch is kept
    // for future per-child constraints.
  }
}

function validateChildComponents(
  parentName: string,
  childNames: readonly string[],
  path: string | undefined,
): void {
  const spec = COMPONENT_STRUCTURE_SPECS[parentName]
  if (spec?.allowedChildren === undefined) return
  for (const child of childNames) {
    if (!spec.allowedChildren.includes(child)) {
      diagnostic(
        'INVALID_COMPONENT_PLACEMENT',
        `<${parentName}> does not allow child component <${child}>`,
        path,
      )
    }
  }
}

function assertComponent(
  name: string,
  path: string | undefined,
): void {
  if (!COMPONENT_NAME.test(name)) {
    diagnostic(
      'RAW_HTML_NOT_ALLOWED',
      `Raw HTML tag <${name}> is not allowed in content Markdown`,
      path,
    )
  }
  if (!CONTENT_COMPONENTS.has(name)) {
    diagnostic(
      'UNKNOWN_COMPONENT',
      `Unknown or retired component <${name}> in content Markdown`,
      path,
    )
  }
}

function createMarkdown() {
  const instance = new MarkdownIt({
    html: true,
    linkify: false,
    typographer: false,
    breaks: false,
  })
  instance.block.ruler.before(
    'html_block',
    'syn_component_block',
    (
      state: StateBlock,
      startLine: number,
      _endLine: number,
      silent: boolean,
    ): boolean => {
      if (state.sCount[startLine]! - state.blkIndent >= 4) return false
      const lineStart = state.bMarks[startLine]! + state.tShift[startLine]!
      const lineEnd = state.eMarks[startLine]!
      const line = state.src.slice(lineStart, lineEnd)
      const path =
        typeof state.env?.path === 'string' ? state.env.path : undefined
      if (!/^<\/?[A-Z]/.test(line)) return false
      const chunks = parseComponentTagLine(line, path, { lenient: true })
      if (chunks === null) return false
      if (silent) return true
      for (const chunk of chunks) {
        const token = state.push('syn_component', '', 0)
        token.meta = {
          kind: chunk.kind,
          name: chunk.name,
          attributes: 'attributes' in chunk ? chunk.attributes : [],
        }
        token.map = [startLine, startLine + 1]
        token.markup = chunk.name ?? ''
      }
      state.line = startLine + 1
      return true
    },
    { alt: [] },
  )
  return instance
}

const md = createMarkdown()

function flattenInlineText(units: InlineUnit[]): string {
  return units
    .map((unit) => {
      if (unit.type === 'text' || unit.type === 'code') return unit.text
      if (
        unit.type === 'link' ||
        unit.type === 'emphasis' ||
        unit.type === 'strong' ||
        unit.type === 'strikethrough'
      ) {
        return flattenInlineText(unit.children)
      }
      return ''
    })
    .join('')
}

function parseInlineTokens(
  tokens: readonly Token[],
  path: string | undefined,
  depth = 0,
): InlineUnit[] {
  if (depth > MAX_PARSE_DEPTH) {
    diagnostic(
      'MARKDOWN_RECURSION_LIMIT',
      'Markdown inline parsing exceeded the maximum nesting depth',
      path,
    )
  }
  type Frame =
    | { kind: 'emphasis' | 'strong' | 'strikethrough'; children: InlineUnit[] }
    | { kind: 'link'; href: string; title?: string; children: InlineUnit[] }
    | {
        kind: 'component'
        name: string
        props: ComponentProps
        children: InlineUnit[]
      }

  const root: InlineUnit[] = []
  const frames: Frame[] = []
  const push = (unit: InlineUnit) => {
    const top = frames.at(-1)
    if (top === undefined) root.push(unit)
    else top.children.push(unit)
  }

  const handleHtml = (token: Token) => {
    const chunks = splitHtmlChunks(token.content, path)
    for (const chunk of chunks) {
      if (chunk.kind === 'comment') continue
      if (chunk.kind === 'text') {
        if (chunk.text !== undefined && chunk.text.length > 0) {
          push({ type: 'text', text: chunk.text })
        }
        continue
      }
      if (chunk.kind === 'close') {
        const top = frames.at(-1)
        if (top === undefined || top.kind !== 'component' || top.name !== chunk.name) {
          diagnostic(
            'INVALID_COMPONENT_MARKUP',
            `Unexpected closing tag </${chunk.name}>`,
            path,
          )
        }
        frames.pop()
        const component: InlineUnit = {
          type: 'component',
          name: top.name,
          props: top.props,
          inlineChildren: top.children,
        }
        push(component)
        continue
      }
      const name = chunk.name!
      if (name === 'br') {
        push({ type: 'break' })
        continue
      }
      assertComponent(name, path)
      const props = normalizeComponentProps(
        name,
        chunk.attributes,
        path,
      )
      if (chunk.kind === 'selfclose') {
        push({
          type: 'component',
          name,
          props,
          inlineChildren: [],
        })
      } else {
        if (frames.length >= MAX_PARSE_DEPTH) {
          diagnostic(
            'MARKDOWN_RECURSION_LIMIT',
            'Markdown component nesting exceeded the maximum depth',
            path,
          )
        }
        frames.push({ kind: 'component', name, props, children: [] })
      }
    }
  }

  for (const token of tokens) {
    switch (token.type) {
      case 'text':
        if (token.content.length > 0) push({ type: 'text', text: token.content })
        break
      case 'code_inline':
        push({ type: 'code', text: token.content })
        break
      case 'softbreak':
        push({ type: 'text', text: ' ' })
        break
      case 'hardbreak':
        push({ type: 'break' })
        break
      case 'em_open':
        frames.push({ kind: 'emphasis', children: [] })
        break
      case 'em_close': {
        const top = frames.pop()
        if (top === undefined || top.kind !== 'emphasis') {
          diagnostic('INVALID_MARKUP', 'Unbalanced emphasis markup', path)
        }
        push({ type: 'emphasis', children: top.children })
        break
      }
      case 'strong_open':
        frames.push({ kind: 'strong', children: [] })
        break
      case 'strong_close': {
        const top = frames.pop()
        if (top === undefined || top.kind !== 'strong') {
          diagnostic('INVALID_MARKUP', 'Unbalanced strong markup', path)
        }
        push({ type: 'strong', children: top.children })
        break
      }
      case 's_open':
        frames.push({ kind: 'strikethrough', children: [] })
        break
      case 's_close': {
        const top = frames.pop()
        if (top === undefined || top.kind !== 'strikethrough') {
          diagnostic('INVALID_MARKUP', 'Unbalanced strikethrough markup', path)
        }
        push({ type: 'strikethrough', children: top.children })
        break
      }
      case 'link_open': {
        const rawHref = token.attrGet('href')
        const href = rawHref === undefined || rawHref === null ? '' : String(rawHref)
        const rawTitle = token.attrGet('title')
        const title =
          rawTitle === undefined || rawTitle === null ? undefined : String(rawTitle)
        frames.push({
          kind: 'link',
          href,
          ...(title === undefined ? {} : { title }),
          children: [],
        })
        break
      }
      case 'link_close': {
        const top = frames.pop()
        if (top === undefined || top.kind !== 'link') {
          diagnostic('INVALID_MARKUP', 'Unbalanced link markup', path)
        }
        push({
          type: 'link',
          href: top.href,
          ...(top.title === undefined ? {} : { title: top.title }),
          children: top.children,
        })
        break
      }
      case 'image': {
        const rawSrc = token.attrGet('src')
        const src = rawSrc === undefined || rawSrc === null ? '' : String(rawSrc)
        const rawTitle = token.attrGet('title')
        const title =
          rawTitle === undefined || rawTitle === null ? undefined : String(rawTitle)
        push({
          type: 'image',
          src,
          alt:
            token.content ||
            flattenInlineText(
              parseInlineTokens(token.children ?? [], path, depth + 1),
            ),
          ...(title === undefined ? {} : { title }),
        })
        break
      }
      case 'html_inline':
        handleHtml(token)
        break
      default:
        diagnostic(
          'UNSUPPORTED_MARKDOWN',
          `Unsupported inline Markdown token "${token.type}"`,
          path,
        )
    }
  }

  if (frames.length > 0) {
    diagnostic('INVALID_COMPONENT_MARKUP', 'Unclosed component or inline markup', path)
  }
  return root
}

const FENCE_OPEN_RE = /^(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^(`{3,}|~{3,})[ \t]*$/
const COMPONENT_CANDIDATE_RE = /^<\/?[A-Z]/

interface LogicalLine {
  raw: string
  body: string
  indent: number
  componentChunks: NamedTagChunk[] | null
  parentFrame?: ComponentFrame
}

interface ComponentFrame {
  name: string | null
  openIndent: number
  dedent: number
}

function countIndent(line: string): { indent: number; body: string } {
  let indent = 0
  let index = 0
  while (index < line.length) {
    const char = line[index]!
    if (char === ' ') {
      indent += 1
      index += 1
    } else if (char === '\t') {
      indent += 4 - (indent % 4)
      index += 1
    } else {
      break
    }
  }
  return { indent, body: line.slice(index) }
}

function dedentRawLine(line: string, columns: number): string {
  if (columns <= 0) return line
  let col = 0
  let index = 0
  while (index < line.length && col < columns) {
    const char = line[index]!
    if (char === ' ') {
      col += 1
      index += 1
    } else if (char === '\t') {
      const next = col + (4 - (col % 4))
      if (next <= columns) {
        col = next
        index += 1
      } else {
        return `${' '.repeat(next - columns)}${line.slice(index + 1)}`
      }
    } else {
      break
    }
  }
  return line.slice(index)
}

function dedentRawText(raw: string, columns: number): string {
  if (columns <= 0) return raw
  return raw
    .split('\n')
    .map((line) => dedentRawLine(line, columns))
    .join('\n')
}

function needsComponentTagContinuation(
  text: string,
  options: { skipInlineCode?: boolean } = {},
): boolean {
  let index = 0
  while (index < text.length) {
    const lt = text.indexOf('<', index)
    if (options.skipInlineCode === true) {
      let backtick = text.indexOf('`', index)
      while (backtick !== -1 && isEscapedBacktick(text, backtick)) {
        backtick = text.indexOf('`', backtick + 1)
      }
      if (backtick !== -1 && (lt === -1 || backtick < lt)) {
        const run = backtickRunLength(text, backtick)
        const close = findClosingBacktickRun(text, backtick + run, run)
        index = close === null ? text.length : close.end
        continue
      }
    }
    if (lt === -1) return false
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4)
      if (end === -1) return false
      index = end + 3
      continue
    }
    if (!/^<\/?[A-Z]/.test(text.slice(lt))) {
      index = lt + 1
      continue
    }
    let cursor = lt + 1
    let quote: '"' | "'" | null = null
    let closed = false
    while (cursor < text.length) {
      const char = text[cursor]!
      if (quote !== null) {
        if (char === quote) quote = null
        cursor += 1
        continue
      }
      if (char === '"' || char === "'") {
        quote = char
        cursor += 1
        continue
      }
      if (char === '>') {
        closed = true
        break
      }
      if (char === '<') break
      cursor += 1
    }
    if (!closed) return true
    index = cursor + 1
  }
  return false
}

function prepareComponentLines(
  markdown: string,
  path: string | undefined,
): string {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n')
  const logical: LogicalLine[] = []
  let fence: { char: string; length: number } | null = null
  let inComment = false
  let inlineCodeTicks: number | null = null
  let inParagraph = false
  let blockContainer: ParagraphContainer = { layers: [] }
  const indentStack: number[] = []

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i]!
    const { indent, body } = countIndent(line)
    const topIndent = indentStack[indentStack.length - 1]
    const relativeIndent =
      topIndent === undefined ? indent : indent - topIndent

    if (fence !== null) {
      const closingMatch = FENCE_CLOSE_RE.exec(body)
      if (
        closingMatch !== null &&
        relativeIndent <= 3 &&
        closingMatch[1]![0] === fence.char &&
        closingMatch[1]!.length >= fence.length
      ) {
        fence = null
      }
      logical.push({
        raw: line,
        body,
        indent,
        componentChunks: null,
      })
      continue
    }

    if (inComment) {
      if (line.includes('-->')) inComment = false
      logical.push({
        raw: line,
        body,
        indent,
        componentChunks: null,
      })
      continue
    }

    if (relativeIndent <= 3) {
      const fenceMatch = FENCE_OPEN_RE.exec(body)
      if (fenceMatch !== null) {
        const marker = fenceMatch[1]!
        fence = { char: marker[0]!, length: marker.length }
        inlineCodeTicks = null
        inParagraph = false
        logical.push({
          raw: line,
          body,
          indent,
          componentChunks: null,
        })
        continue
      }
    }

    if (line.trim().length === 0) {
      inlineCodeTicks = null
      inParagraph = false
      logical.push({
        raw: line,
        body,
        indent,
        componentChunks: null,
      })
      continue
    }

    const paragraphWasOpen: boolean = inParagraph
    const resolvedPrevious: ResolvedContainerLine | null = paragraphWasOpen
      ? resolveContainerLine(line, topIndent, blockContainer)
      : null
    const previousStartsList: boolean =
      resolvedPrevious !== null &&
      !resolvedPrevious.nested &&
      resolvedPrevious.relativeIndent <= 3 &&
      isParagraphInterruptingListText(
        resolvedPrevious.contentLine.trimStart(),
      )
    const startsNewBlock: boolean =
      !paragraphWasOpen ||
      resolvedPrevious!.nested ||
      previousStartsList
    const lineStart = startsNewBlock
      ? resolveParagraphStart(line, topIndent, blockContainer)
      : null
    const effectiveContainer =
      lineStart === null ? blockContainer : lineStart.container
    const resolvedCurrent: ResolvedContainerLine =
      lineStart === null
        ? resolvedPrevious!
        : {
            contentLine: lineStart.contentLine,
            relativeIndent: lineStart.relativeIndent,
            lazy: false,
            nested: false,
          }
    if (startsNewBlock) blockContainer = effectiveContainer
    const continuesParagraph: boolean = paragraphWasOpen && !startsNewBlock
    const resolvedTrimmed = resolvedCurrent.contentLine.trimStart()
    const isAtxHeading: boolean =
      (relativeIndent <= 3 && isAtxHeadingText(body)) ||
      (!resolvedCurrent.nested &&
        resolvedCurrent.relativeIndent <= 3 &&
        isAtxHeadingText(resolvedTrimmed))
    const isSetextUnderline: boolean =
      continuesParagraph &&
      !resolvedCurrent.lazy &&
      !resolvedCurrent.nested &&
      resolvedCurrent.relativeIndent <= 3 &&
      isSetextUnderlineText(resolvedTrimmed)
    const isThematicBreak: boolean =
      (relativeIndent <= 3 && isThematicBreakText(body)) ||
      (!resolvedCurrent.nested &&
        resolvedCurrent.relativeIndent <= 3 &&
        isThematicBreakText(resolvedTrimmed))
    const isHtmlCommentLine: boolean =
      (relativeIndent <= 3 && body.startsWith('<!--')) ||
      (!resolvedCurrent.nested &&
        resolvedCurrent.relativeIndent <= 3 &&
        resolvedTrimmed.startsWith('<!--'))
    const isHeadingLine: boolean = isAtxHeading || isSetextUnderline
    const isStandaloneIndentedCode: boolean =
      !continuesParagraph && resolvedCurrent.relativeIndent >= 4
    if (isHeadingLine || isStandaloneIndentedCode) inlineCodeTicks = null
    const startedInInlineCode: boolean = inlineCodeTicks !== null
    const scanned: InlineCodeScanResult = isStandaloneIndentedCode
      ? { ticks: null, opensCommentBlock: false }
      : scanInlineCodeLine(line, inlineCodeTicks, {
          canContinueAcrossLines: (ticks) =>
            !isHeadingLine &&
            hasClosingBacktickBeforeBlockEnd(
              rawLines,
              i + 1,
              ticks,
              topIndent,
              effectiveContainer,
            ),
        })
    inlineCodeTicks = scanned.ticks

    if (scanned.opensCommentBlock) {
      inComment = true
      inlineCodeTicks = null
      inParagraph = false
      logical.push({
        raw: line,
        body,
        indent,
        componentChunks: null,
      })
      continue
    }

    if (
      !startedInInlineCode &&
      relativeIndent < 4 &&
      COMPONENT_CANDIDATE_RE.test(body)
    ) {
      const consumedRaw = [line]
      let combinedBody = body
      while (
        needsComponentTagContinuation(combinedBody, { skipInlineCode: true }) &&
        i + 1 < rawLines.length
      ) {
        i += 1
        const continuationRaw = rawLines[i]!
        consumedRaw.push(continuationRaw)
        combinedBody = `${combinedBody} ${continuationRaw.trim()}`
      }
      if (needsComponentTagContinuation(combinedBody, { skipInlineCode: true })) {
        diagnostic(
          'MALFORMED_HTML',
          `Unterminated HTML tag near ${JSON.stringify(combinedBody.slice(0, 40))}`,
          path,
        )
      }
      const componentChunks = parseComponentTagLine(combinedBody, path, {
        lenient: true,
      })
      logical.push({
        raw: consumedRaw.join('\n'),
        body: combinedBody,
        indent,
        componentChunks,
      })
      if (componentChunks !== null) {
        for (const chunk of componentChunks) {
          if (chunk.kind === 'open') indentStack.push(indent)
          else if (chunk.kind === 'close' && indentStack.length > 0) {
            indentStack.pop()
          }
        }
      }
      inParagraph = componentChunks === null
      continue
    }

    logical.push({
      raw: line,
      body,
      indent,
      componentChunks: null,
    })
    inParagraph = !(
      isStandaloneIndentedCode ||
      isHeadingLine ||
      isThematicBreak ||
      isHtmlCommentLine
    )
  }

  const root: ComponentFrame = { name: null, openIndent: 0, dedent: 0 }
  const stack: ComponentFrame[] = [root]
  for (const entry of logical) {
    if (entry.componentChunks === null) {
      entry.parentFrame = stack[stack.length - 1]
      continue
    }
    let assignedParent = false
    for (const chunk of entry.componentChunks) {
      if (chunk.kind === 'open') {
        const parent = stack[stack.length - 1]!
        if (!assignedParent) {
          entry.parentFrame = parent
          assignedParent = true
        }
        const frame: ComponentFrame = {
          name: chunk.name,
          openIndent: entry.indent,
          dedent: entry.indent,
        }
        stack.push(frame)
      } else if (chunk.kind === 'selfclose') {
        if (!assignedParent) {
          entry.parentFrame = stack[stack.length - 1]
          assignedParent = true
        }
      } else {
        const top = stack[stack.length - 1]!
        if (top !== root && top.name === chunk.name) {
          stack.pop()
          entry.parentFrame = stack[stack.length - 1]
          assignedParent = true
        } else if (!assignedParent) {
          entry.parentFrame = top
          assignedParent = true
        }
      }
    }
  }

  const output: string[] = []
  const pushBlank = () => {
    if (output.length > 0 && output[output.length - 1] !== '') {
      output.push('')
    }
  }
  for (const entry of logical) {
    const dedent = entry.parentFrame?.dedent ?? 0
    let outLine: string
    if (entry.componentChunks !== null) {
      const indent = Math.max(0, entry.indent - dedent)
      outLine = `${' '.repeat(indent)}${entry.body}`
    } else if (dedent === 0) {
      outLine = entry.raw
    } else {
      outLine = dedentRawText(entry.raw, dedent)
    }
    if (entry.componentChunks !== null) {
      pushBlank()
      output.push(outLine)
      output.push('')
    } else {
      output.push(outLine)
    }
  }
  return output.join('\n')
}

/** Tokenize Markdown with the theme's parser configuration. */
export function tokenizeMarkdown(
  markdown: string,
  options: { path?: string } = {},
): Token[] {
  const source = prepareComponentLines(markdown, options.path)
  const env: Record<string, unknown> = {}
  if (options.path !== undefined) env.path = options.path
  return md.parse(source, env)
}

function collectInlineComponentNames(
  units: readonly InlineUnit[],
): string[] {
  const names: string[] = []
  for (const unit of units) {
    if (
      unit.type === 'link' ||
      unit.type === 'emphasis' ||
      unit.type === 'strong' ||
      unit.type === 'strikethrough'
    ) {
      names.push(...collectInlineComponentNames(unit.children))
    } else if (unit.type === 'component') {
      names.push(unit.name)
    }
  }
  return names
}

interface InlineValidationContext {
  parentComponent?: string
  insideLink: boolean
  insideButton: boolean
}

function validateInlineUnits(
  units: readonly InlineUnit[],
  context: InlineValidationContext,
  path: string | undefined,
): string[] {
  const immediateComponents: string[] = []
  for (const unit of units) {
    if (unit.type === 'link') {
      if (!isSafeLinkHref(unit.href)) {
        diagnostic(
          'UNSAFE_LINK_URL',
          `Unsafe or empty link URL "${unit.href}"`,
          path,
        )
      }
      if (context.insideButton) {
        diagnostic(
          'INVALID_COMPONENT_PLACEMENT',
          '<Button> content cannot contain links',
          path,
        )
      }
      for (const child of validateInlineUnits(
        unit.children,
        { ...context, insideLink: true },
        path,
      )) {
        immediateComponents.push(child)
      }
    } else if (
      unit.type === 'emphasis' ||
      unit.type === 'strong' ||
      unit.type === 'strikethrough'
    ) {
      for (const child of validateInlineUnits(
        unit.children,
        context,
        path,
      )) {
        immediateComponents.push(child)
      }
    } else if (unit.type === 'component') {
      if (context.insideButton) {
        diagnostic(
          'INVALID_COMPONENT_PLACEMENT',
          `<Button> content cannot contain component <${unit.name}>`,
          path,
        )
      }
      if (context.insideLink && unit.name === 'Button') {
        diagnostic(
          'INVALID_COMPONENT_PLACEMENT',
          'Links cannot contain <Button>',
          path,
        )
      }
      validateComponentStructure(
        unit.name,
        context.parentComponent,
        true,
        path,
      )
      immediateComponents.push(unit.name)
      const childComponents = validateInlineUnits(
        unit.inlineChildren,
        {
          parentComponent: unit.name,
          insideLink: context.insideLink,
          insideButton: context.insideButton || unit.name === 'Button',
        },
        path,
      )
      validateChildComponents(unit.name, childComponents, path)
    }
  }
  return immediateComponents
}

function validateBlockUnits(
  units: readonly RenderUnit[],
  parentComponent: string | undefined,
  path: string | undefined,
  depth = 0,
): void {
  if (depth > MAX_PARSE_DEPTH) {
    diagnostic(
      'MARKDOWN_RECURSION_LIMIT',
      'Markdown component nesting exceeded the maximum depth',
      path,
    )
  }
  const inlineContext: InlineValidationContext = {
    parentComponent,
    insideLink: false,
    insideButton: parentComponent === 'Button',
  }
  for (const unit of units) {
    if (unit.type === 'paragraph' || unit.type === 'heading') {
      const childComponents = validateInlineUnits(
        unit.children,
        inlineContext,
        path,
      )
      if (parentComponent !== undefined) {
        validateChildComponents(parentComponent, childComponents, path)
      }
    } else if (unit.type === 'blockquote') {
      validateBlockUnits(unit.children, parentComponent, path, depth + 1)
    } else if (unit.type === 'list') {
      for (const item of unit.items) {
        validateBlockUnits(item, parentComponent, path, depth + 1)
      }
    } else if (unit.type === 'table') {
      for (const cell of unit.head) {
        validateInlineUnits(cell, inlineContext, path)
      }
      for (const row of unit.rows) {
        for (const cell of row) {
          validateInlineUnits(cell, inlineContext, path)
        }
      }
    } else if (unit.type === 'component') {
      validateComponentStructure(unit.name, parentComponent, false, path)
      if (unit.name === 'Button') {
        let paragraphCount = 0
        for (const child of unit.children) {
          if (child.type !== 'paragraph') {
            diagnostic(
              'INVALID_COMPONENT_PLACEMENT',
              '<Button> only allows non-interactive inline content',
              path,
            )
          }
          paragraphCount += 1
        }
        if (paragraphCount > 1) {
          diagnostic(
            'INVALID_COMPONENT_PLACEMENT',
            '<Button> allows only one inline content paragraph',
            path,
          )
        }
      }
      const spec = COMPONENT_STRUCTURE_SPECS[unit.name]
      const childComponents: string[] = []
      const nonComponentChildren: RenderUnit[] = []
      for (const child of unit.children) {
        if (child.type === 'component') {
          childComponents.push(child.name)
        } else {
          if (child.type === 'paragraph' || child.type === 'heading') {
            childComponents.push(
              ...collectInlineComponentNames(child.children),
            )
          }
          const hasMeaningfulContent =
            child.type !== 'paragraph' ||
            child.children.some(
              (inline) =>
                inline.type !== 'text' || inline.text.trim().length > 0,
            )
          if (hasMeaningfulContent) nonComponentChildren.push(child)
        }
      }
      if (spec?.allowedChildren !== undefined) {
        validateChildComponents(unit.name, childComponents, path)
        if (
          spec.allowedChildren.length > 0 &&
          nonComponentChildren.length > 0
        ) {
          diagnostic(
            'INVALID_COMPONENT_PLACEMENT',
            `<${unit.name}> only allows ${spec.allowedChildren
              .map((child) => `<${child}>`)
              .join(', ')} children`,
            path,
          )
        }
      }
      validateBlockUnits(unit.children, unit.name, path, depth + 1)
    }
  }
}

function assertNoRemovedFormatter(
  markdown: string,
  path: string | undefined,
): void {
  if (/^:{3,}\s*home-logo\s*$/m.test(markdown)) {
    diagnostic(
      'UNSUPPORTED_FORMATTER',
      'The home-logo formatter was removed; put brand images in theme brand options',
      path,
    )
  }
}

/** Parse a Markdown fragment to render units. */
export function compileMarkdownToRenderUnits(
  markdown: string,
  options: { path?: string } = {},
): RenderUnit[] {
  const path = options.path
  assertNoRemovedFormatter(markdown, path)
  const units = convertTokens(tokenizeMarkdown(markdown, { path }), path, 0)
  validateBlockUnits(units, undefined, path)
  return units
}

const MARKDOWN_CACHE_LIMIT = 512
const tokenCache = new Map<string, Token[]>()
const unitCache = new Map<string, RenderUnit[]>()

function cacheKey(markdown: string, path: string | undefined): string {
  return `${path ?? ''}\u0000${markdown}`
}

function deepFreeze<T>(value: T, seen = new Set<object>()): T {
  if (typeof value !== 'object' || value === null) return value
  if (seen.has(value)) return value
  seen.add(value)
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (descriptor !== undefined && 'value' in descriptor) {
      deepFreeze(descriptor.value, seen)
    }
  }
  return Object.freeze(value)
}

function cacheGet<T>(cache: Map<string, T>, key: string): T | undefined {
  const value = cache.get(key)
  if (value !== undefined) {
    cache.delete(key)
    cache.set(key, value)
  }
  return value
}

function cacheSet<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.has(key)) cache.delete(key)
  while (cache.size >= MARKDOWN_CACHE_LIMIT) {
    const oldest = cache.keys().next()
    if (oldest.done === true) break
    cache.delete(oldest.value)
  }
  cache.set(key, deepFreeze(value))
}

/** Shared tokenization cache for compiler passes that revisit a body. */
export function tokenizeMarkdownCached(
  markdown: string,
  options: { path?: string } = {},
): Token[] {
  const key = cacheKey(markdown, options.path)
  const cached = cacheGet(tokenCache, key)
  if (cached !== undefined) return cached
  const tokens = tokenizeMarkdown(markdown, options)
  cacheSet(tokenCache, key, tokens)
  return deepFreeze(tokens)
}

/**
 * Shared compiled-body cache used by asset scanning and page-data building.
 * Returned units are treated as read-only by callers.
 */
export function compileMarkdownToRenderUnitsCached(
  markdown: string,
  options: { path?: string } = {},
): RenderUnit[] {
  const key = cacheKey(markdown, options.path)
  const cached = cacheGet(unitCache, key)
  if (cached !== undefined) return cached
  const path = options.path
  assertNoRemovedFormatter(markdown, path)
  const units = convertTokens(tokenizeMarkdownCached(markdown, options), path, 0)
  validateBlockUnits(units, undefined, path)
  cacheSet(unitCache, key, units)
  return deepFreeze(units)
}

function convertInlineComponent(
  unit: Extract<InlineUnit, { type: 'component' }>,
): RenderUnit {
  const children: RenderUnit[] = []
  let buffer: InlineUnit[] = []
  const flush = () => {
    if (buffer.some((child) => child.type !== 'text' || child.text.trim().length > 0)) {
      children.push({ type: 'paragraph', children: buffer })
    }
    buffer = []
  }
  for (const child of unit.inlineChildren) {
    if (child.type === 'component') {
      flush()
      children.push(convertInlineComponent(child))
    } else {
      buffer.push(child)
    }
  }
  flush()
  return {
    type: 'component',
    name: unit.name,
    props: unit.props,
    children,
  }
}

function convertTokens(
  tokens: readonly Token[],
  path: string | undefined,
  depth = 0,
): RenderUnit[] {
  if (depth > MAX_PARSE_DEPTH) {
    diagnostic(
      'MARKDOWN_RECURSION_LIMIT',
      'Markdown parsing exceeded the maximum nesting depth',
      path,
    )
  }
  type Frame =
    | { kind: 'blockquote'; children: RenderUnit[] }
    | { kind: 'list'; ordered: boolean; items: RenderUnit[][]; current: RenderUnit[] }
    | { kind: 'component'; name: string; props: ComponentProps; children: RenderUnit[] }

  const root: RenderUnit[] = []
  const frames: Frame[] = []

  const currentTarget = (): RenderUnit[] => {
    const top = frames.at(-1)
    if (top === undefined) return root
    if (top.kind === 'list') return top.current
    return top.children
  }

  const pushUnit = (unit: RenderUnit) => {
    currentTarget().push(unit)
  }

  const handleBlockChunk = (
    chunk: Extract<TagChunk, { name: string }>,
  ): void => {
    if (chunk.kind === 'close') {
      const top = frames.at(-1)
      if (
        top === undefined ||
        top.kind !== 'component' ||
        top.name !== chunk.name
      ) {
        diagnostic(
          'INVALID_COMPONENT_MARKUP',
          `Unexpected closing tag </${chunk.name}>`,
          path,
        )
      }
      frames.pop()
      const unit: RenderUnit = {
        type: 'component',
        name: top.name,
        props: top.props,
        children: top.children,
      }
      pushUnit(unit)
      return
    }
    const name = chunk.name
    if (name === 'br') return
    assertComponent(name, path)
    const props = normalizeComponentProps(name, chunk.attributes, path)
    if (chunk.kind === 'selfclose') {
      pushUnit({ type: 'component', name, props, children: [] })
    } else {
      if (frames.length >= MAX_PARSE_DEPTH) {
        diagnostic(
          'MARKDOWN_RECURSION_LIMIT',
          'Markdown component nesting exceeded the maximum depth',
          path,
        )
      }
      frames.push({ kind: 'component', name, props, children: [] })
    }
  }

  const handleHtmlBlock = (content: string): void => {
    const chunks = splitHtmlChunks(content, path)
    for (const chunk of chunks) {
      if (chunk.kind === 'comment') continue
      if (chunk.kind === 'text') {
        if (chunk.text === undefined) continue
        const trimmed = chunk.text.trim()
        if (trimmed.length === 0) continue
        if (chunk.text.length >= content.length) {
          diagnostic(
            'UNSUPPORTED_HTML',
            'Unsupported HTML block in content Markdown',
            path,
          )
        }
        const units = convertTokens(
          tokenizeMarkdown(chunk.text, { path }),
          path,
          depth + 1,
        )
        for (const unit of units) pushUnit(unit)
        continue
      }
      handleBlockChunk(chunk)
    }
  }

  let index = 0
  while (index < tokens.length) {
    const token = tokens[index]!
    switch (token.type) {
      case 'heading_open': {
        const inline = tokens[index + 1]
        const level = Number(token.tag.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6
        pushUnit({
          type: 'heading',
          level: level >= 1 && level <= 6 ? level : 1,
          children:
            inline?.type === 'inline'
              ? parseInlineTokens(inline.children ?? [], path, depth)
              : [],
        })
        index += 3
        break
      }
      case 'paragraph_open': {
        const inline = tokens[index + 1]
        if (inline?.type === 'inline') {
          const children = parseInlineTokens(inline.children ?? [], path, depth)
          const significant = children.filter(
            (unit) => unit.type !== 'text' || unit.text.trim().length > 0,
          )
          if (
            significant.length > 0 &&
            significant.every((unit) => unit.type === 'component')
          ) {
            for (const unit of significant) {
              if (unit.type === 'component') {
                pushUnit(convertInlineComponent(unit))
              }
            }
          } else {
            pushUnit({ type: 'paragraph', children })
          }
          index += 3
        } else {
          index += 1
        }
        break
      }
      case 'bullet_list_open':
        frames.push({
          kind: 'list',
          ordered: false,
          items: [],
          current: [],
        })
        index += 1
        break
      case 'ordered_list_open':
        frames.push({
          kind: 'list',
          ordered: true,
          items: [],
          current: [],
        })
        index += 1
        break
      case 'list_item_open': {
        const top = frames.at(-1)
        if (top?.kind === 'list') {
          top.current = []
        }
        index += 1
        break
      }
      case 'list_item_close': {
        const top = frames.at(-1)
        if (top?.kind === 'list') {
          top.items.push(top.current)
          top.current = []
        }
        index += 1
        break
      }
      case 'bullet_list_close':
      case 'ordered_list_close': {
        const top = frames.pop()
        if (top?.kind === 'list') {
          pushUnit({
            type: 'list',
            ordered: top.ordered,
            items: top.items,
          })
        }
        index += 1
        break
      }
      case 'blockquote_open':
        frames.push({ kind: 'blockquote', children: [] })
        index += 1
        break
      case 'blockquote_close': {
        const top = frames.pop()
        if (top?.kind === 'blockquote') {
          pushUnit({ type: 'blockquote', children: top.children })
        }
        index += 1
        break
      }
      case 'fence':
      case 'code_block': {
        const language = token.info.trim().split(/\s+/)[0]
        pushUnit({
          type: 'code',
          ...(language ? { language } : {}),
          content: token.content.replace(/\n$/, ''),
        })
        index += 1
        break
      }
      case 'hr':
        pushUnit({ type: 'hr' })
        index += 1
        break
      case 'html_block':
        handleHtmlBlock(token.content)
        index += 1
        break
      case 'syn_component': {
        const meta = token.meta as {
          kind?: TagChunk['kind']
          name?: string
          attributes?: RawAttribute[]
        } | null
        if (
          meta === null ||
          meta === undefined ||
          meta.name === undefined ||
          (meta.kind !== 'open' &&
            meta.kind !== 'close' &&
            meta.kind !== 'selfclose')
        ) {
          diagnostic(
            'INVALID_COMPONENT_MARKUP',
            'Invalid component token produced by Markdown parser',
            path,
          )
        }
        handleBlockChunk({
          kind: meta.kind,
          name: meta.name,
          attributes: meta.attributes ?? [],
        })
        index += 1
        break
      }
      case 'table_open': {
        let cursor = index + 1
        let inHead = true
        let head: InlineUnit[][] = []
        let align: Array<'left' | 'center' | 'right' | null> = []
        const rows: InlineUnit[][][] = []
        const parseRow = (
          rowStart: number,
        ): {
          cells: InlineUnit[][]
          aligns: Array<'left' | 'center' | 'right' | null>
          next: number
        } => {
          let rowCursor = rowStart
          if (tokens[rowCursor]?.type === 'tr_open') rowCursor += 1
          const cells: InlineUnit[][] = []
          const aligns: Array<'left' | 'center' | 'right' | null> = []
          while (
            rowCursor < tokens.length &&
            tokens[rowCursor]!.type !== 'tr_close' &&
            tokens[rowCursor]!.type !== 'table_close'
          ) {
            const cellToken = tokens[rowCursor]!
            if (
              cellToken.type === 'th_open' ||
              cellToken.type === 'td_open'
            ) {
              const style = cellToken.attrGet('style')
              const match =
                typeof style === 'string'
                  ? /text-align:\s*(left|center|right)/.exec(style)
                  : null
              aligns.push(
                (match?.[1] as 'left' | 'center' | 'right' | undefined) ??
                  null,
              )
              rowCursor += 1
              const inline =
                tokens[rowCursor]?.type === 'inline'
                  ? tokens[rowCursor]!
                  : undefined
              if (inline !== undefined) rowCursor += 1
              if (
                tokens[rowCursor]?.type === 'th_close' ||
                tokens[rowCursor]?.type === 'td_close'
              ) {
                rowCursor += 1
              }
              cells.push(
                inline === undefined
                  ? []
                  : parseInlineTokens(inline.children ?? [], path, depth),
              )
              continue
            }
            rowCursor += 1
          }
          if (tokens[rowCursor]?.type === 'tr_close') rowCursor += 1
          return { cells, aligns, next: rowCursor }
        }
        while (
          cursor < tokens.length &&
          tokens[cursor]!.type !== 'table_close'
        ) {
          const current = tokens[cursor]!
          if (current.type === 'thead_open' || current.type === 'thead_close') {
            inHead = current.type === 'thead_open'
            cursor += 1
            continue
          }
          if (current.type === 'tbody_open') {
            inHead = false
            cursor += 1
            continue
          }
          if (current.type === 'tr_open') {
            const row = parseRow(cursor)
            cursor = row.next
            if (inHead) {
              head = row.cells
              align = row.aligns
            } else {
              rows.push(row.cells)
              if (align.length === 0) align = row.aligns
            }
            continue
          }
          cursor += 1
        }
        if (tokens[cursor]?.type === 'table_close') cursor += 1
        pushUnit({ type: 'table', head, rows, align })
        index = cursor
        break
      }
      case 'heading_close':
      case 'paragraph_close':
      case 'inline':
      case 'thead_open':
      case 'thead_close':
      case 'tbody_open':
      case 'tbody_close':
      case 'tr_open':
      case 'tr_close':
      case 'th_open':
      case 'th_close':
      case 'td_open':
      case 'td_close':
      case 'table_close':
        index += 1
        break
      default:
        diagnostic(
          'UNSUPPORTED_MARKDOWN',
          `Unsupported Markdown token "${token.type}"`,
          path,
        )
    }
  }

  if (frames.length > 0) {
    diagnostic('INVALID_COMPONENT_MARKUP', 'Unclosed block component or list', path)
  }
  return root
}

function rewriteComponentProps(
  name: string,
  props: ComponentProps,
  resolve: (ref: string) => string | undefined,
): ComponentProps {
  const specs = COMPONENT_PROP_SPECS[name]
  const rewritten: ComponentProps = {}
  for (const [key, value] of Object.entries(props)) {
    const spec =
      specs !== undefined && Object.hasOwn(specs, key) ? specs[key] : undefined
    rewritten[key] =
      spec?.type === 'asset' && typeof value === 'string'
        ? (resolve(value) ?? value)
        : value
  }
  return rewritten
}

/** Rewrite package-relative asset refs inside render units to public URLs. */
export function rewriteRenderUnitAssets(
  units: RenderUnit[],
  resolve: (ref: string) => string | undefined,
): RenderUnit[] {
  const mapInline = (inline: InlineUnit[]): InlineUnit[] =>
    inline.map((unit) => {
      if (unit.type === 'image') {
        return { ...unit, src: resolve(unit.src) ?? unit.src }
      }
      if (unit.type === 'link') {
        return { ...unit, href: resolve(unit.href) ?? unit.href, children: mapInline(unit.children) }
      }
      if (
        unit.type === 'emphasis' ||
        unit.type === 'strong' ||
        unit.type === 'strikethrough'
      ) {
        return { ...unit, children: mapInline(unit.children) }
      }
      if (unit.type === 'component') {
        return {
          ...unit,
          props: rewriteComponentProps(unit.name, unit.props, resolve),
          inlineChildren: mapInline(unit.inlineChildren),
        }
      }
      return unit
    })

  return units.map((unit) => {
    if (unit.type === 'paragraph' || unit.type === 'heading') {
      return { ...unit, children: mapInline(unit.children) }
    }
    if (unit.type === 'blockquote') {
      return { ...unit, children: rewriteRenderUnitAssets(unit.children, resolve) }
    }
    if (unit.type === 'list') {
      return {
        ...unit,
        items: unit.items.map((item) => rewriteRenderUnitAssets(item, resolve)),
      }
    }
    if (unit.type === 'table') {
      return {
        ...unit,
        head: unit.head.map(mapInline),
        rows: unit.rows.map((row) => row.map(mapInline)),
      }
    }
    if (unit.type === 'component') {
      return {
        ...unit,
        props: rewriteComponentProps(unit.name, unit.props, resolve),
        children: rewriteRenderUnitAssets(unit.children, resolve),
      }
    }
    return unit
  })
}

/** Walk render units and collect component nodes. */
export function walkRenderUnits(
  units: readonly RenderUnit[],
  visitor: (name: string, props: ComponentProps) => void,
): void {
  const walkInline = (inline: readonly InlineUnit[]) => {
    for (const unit of inline) {
      if (
        unit.type === 'link' ||
        unit.type === 'emphasis' ||
        unit.type === 'strong' ||
        unit.type === 'strikethrough'
      ) {
        walkInline(unit.children)
      } else if (unit.type === 'component') {
        visitor(unit.name, unit.props)
        walkInline(unit.inlineChildren)
      }
    }
  }
  for (const unit of units) {
    if (unit.type === 'paragraph' || unit.type === 'heading') {
      walkInline(unit.children)
    } else if (unit.type === 'blockquote') {
      walkRenderUnits(unit.children, visitor)
    } else if (unit.type === 'list') {
      for (const item of unit.items) walkRenderUnits(item, visitor)
    } else if (unit.type === 'table') {
      for (const cell of unit.head) walkInline(cell)
      for (const row of unit.rows) for (const cell of row) walkInline(cell)
    } else if (unit.type === 'component') {
      visitor(unit.name, unit.props)
      walkRenderUnits(unit.children, visitor)
    }
  }
}
