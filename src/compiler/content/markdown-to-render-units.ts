import MarkdownIt from 'markdown-it'
import type { Token } from 'markdown-it'
import { fail } from '../diagnostics.js'
import type {
  ComponentProps,
  InlineUnit,
  RenderUnit,
} from '../../shared/render-unit.js'
import { COMPONENT_PROP_SPECS } from './component-schema.js'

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

export function parseAttributes(raw: string): ComponentProps {
  const props: ComponentProps = {}
  const attrPattern =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const match of raw.matchAll(attrPattern)) {
    const name = match[1]
    if (name === undefined || name.length === 0) continue
    const value = match[2] ?? match[3] ?? match[4]
    props[name] = value === undefined ? true : value
  }
  return props
}

interface TagChunk {
  kind: 'open' | 'close' | 'selfclose' | 'comment' | 'text'
  name?: string
  props?: ComponentProps
  text?: string
}

const CLOSE_TAG_RE = /^<\/\s*([A-Za-z][\w.-]*)\s*>/
const OPEN_TAG_RE = /^<([A-Za-z][\w.-]*)/

function splitHtmlChunks(
  source: string,
  path: string | undefined,
): TagChunk[] {
  const chunks: TagChunk[] = []
  let index = 0
  let textStart = 0

  const flushText = (end: number): void => {
    if (end > textStart) {
      chunks.push({ kind: 'text', text: source.slice(textStart, end) })
    }
  }

  while (index < source.length) {
    const lt = source.indexOf('<', index)
    if (lt === -1) break

    if (source.startsWith('<!--', lt)) {
      const commentEnd = source.indexOf('-->', lt + 4)
      if (commentEnd === -1) {
        index = lt + 1
        continue
      }
      flushText(lt)
      chunks.push({ kind: 'comment' })
      index = commentEnd + 3
      textStart = index
      continue
    }

    const closeMatch = CLOSE_TAG_RE.exec(source.slice(lt))
    if (closeMatch !== null) {
      flushText(lt)
      chunks.push({ kind: 'close', name: closeMatch[1]! })
      index = lt + closeMatch[0].length
      textStart = index
      continue
    }

    const openMatch = OPEN_TAG_RE.exec(source.slice(lt))
    if (openMatch === null) {
      index = lt + 1
      continue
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
      cursor += 1
    }
    if (tagEnd === -1) {
      index = lt + 1
      continue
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
      props: parseAttributes(rawAttrs),
    })
    index = tagEnd + 1
    textStart = index
  }

  flushText(source.length)
  return chunks
}

function normalizeComponentProps(
  name: string,
  rawProps: ComponentProps,
  path: string | undefined,
): ComponentProps {
  const specs = COMPONENT_PROP_SPECS[name]
  if (specs === undefined) return rawProps
  const props: ComponentProps = {}
  for (const [rawKey, rawValue] of Object.entries(rawProps)) {
    const isDynamic =
      rawKey.startsWith(':') || rawKey.startsWith('v-bind:')
    const key = isDynamic
      ? rawKey.startsWith('v-bind:')
        ? rawKey.slice('v-bind:'.length)
        : rawKey.slice(1)
      : rawKey
    if (key.length === 0) {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Empty prop name on <${name}>`,
        path,
      )
    }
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
    if (spec.type === 'boolean') {
      if (isDynamic) {
        if (rawValue === true) {
          diagnostic(
            'INVALID_COMPONENT_PROP',
            `Dynamic prop "${rawKey}" on <${name}> requires an explicit true or false value`,
            path,
          )
        }
        const expression = String(rawValue).trim()
        if (expression !== 'true' && expression !== 'false') {
          diagnostic(
            'INVALID_COMPONENT_PROP',
            `Dynamic prop "${rawKey}" on <${name}> must be true or false`,
            path,
          )
        }
        props[key] = expression === 'true'
        continue
      }
      if (rawValue === true) {
        props[key] = true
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
      props[key] = literal === 'true'
      continue
    }
    if (isDynamic) {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Dynamic prop "${rawKey}" on <${name}> is only supported for boolean props`,
        path,
      )
    }
    if (rawValue === true) {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Prop "${key}" on <${name}> requires a string value`,
        path,
      )
    }
    if (typeof rawValue !== 'string') {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Prop "${key}" on <${name}> requires a string value`,
        path,
      )
    }
    if (spec.values !== undefined && !spec.values.includes(rawValue)) {
      diagnostic(
        'INVALID_COMPONENT_PROP',
        `Invalid value "${rawValue}" for prop "${key}" on <${name}>; expected one of ${spec.values.join(', ')}`,
        path,
      )
    }
    props[key] = rawValue
  }
  for (const [key, spec] of Object.entries(specs)) {
    if ('required' in spec && spec.required && !Object.hasOwn(props, key)) {
      diagnostic(
        'MISSING_COMPONENT_PROP',
        `Missing required prop "${key}" on <${name}>`,
        path,
      )
    }
  }
  return props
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
  return new MarkdownIt({
    html: true,
    linkify: false,
    typographer: false,
    breaks: false,
  })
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
): InlineUnit[] {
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
        chunk.props ?? {},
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
          alt: token.content || flattenInlineText(parseInlineTokens(token.children ?? [], path)),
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

/** Tokenize Markdown with the theme's parser configuration. */
export function tokenizeMarkdown(markdown: string): Token[] {
  const source = markdown.replace(/\r\n/g, '\n')
  return md.parse(source, {})
}

/** Parse a Markdown fragment to render units. */
export function compileMarkdownToRenderUnits(
  markdown: string,
  options: { path?: string } = {},
): RenderUnit[] {
  const path = options.path
  if (/^:{3,}\s*home-logo\s*$/m.test(markdown)) {
    diagnostic(
      'UNSUPPORTED_FORMATTER',
      'The home-logo formatter was removed; put brand images in theme brand options',
      path,
    )
  }
  return convertTokens(tokenizeMarkdown(markdown), path)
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
): RenderUnit[] {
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

  const handleHtmlBlock = (content: string) => {
    const chunks = splitHtmlChunks(content, path)
    for (const chunk of chunks) {
      if (chunk.kind === 'comment') continue
      if (chunk.kind === 'text') {
        if (chunk.text === undefined) continue
        const trimmed = chunk.text.trim()
        if (trimmed.length === 0) continue
        // Text inside a component tag on the same line: parse as Markdown
        // fragment unless we are inside a list item being built.
        const units = convertTokens(tokenizeMarkdown(chunk.text), path)
        for (const unit of units) pushUnit(unit)
        continue
      }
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
        continue
      }
      const name = chunk.name!
      if (name === 'br') continue
      assertComponent(name, path)
      const props = normalizeComponentProps(
        name,
        chunk.props ?? {},
        path,
      )
      if (chunk.kind === 'selfclose') {
        pushUnit({ type: 'component', name, props, children: [] })
      } else {
        frames.push({ kind: 'component', name, props, children: [] })
      }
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
              ? parseInlineTokens(inline.children ?? [], path)
              : [],
        })
        index += 3
        break
      }
      case 'paragraph_open': {
        const inline = tokens[index + 1]
        if (inline?.type === 'inline') {
          const children = parseInlineTokens(inline.children ?? [], path)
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
                  : parseInlineTokens(inline.children ?? [], path),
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
  props: ComponentProps,
  resolve: (ref: string) => string | undefined,
): ComponentProps {
  const rewritten: ComponentProps = {}
  for (const [key, value] of Object.entries(props)) {
    rewritten[key] =
      typeof value === 'string' ? (resolve(value) ?? value) : value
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
          props: rewriteComponentProps(unit.props, resolve),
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
        props: rewriteComponentProps(unit.props, resolve),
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
