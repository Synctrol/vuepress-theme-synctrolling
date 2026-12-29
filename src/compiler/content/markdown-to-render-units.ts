import MarkdownIt from 'markdown-it'
import type { Token } from 'markdown-it'
import { fail } from '../diagnostics.js'
import type {
  ComponentProps,
  InlineUnit,
  RenderUnit,
} from '../../shared/render-unit.js'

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

function splitHtmlChunks(
  source: string,
  path: string | undefined,
): TagChunk[] {
  const chunks: TagChunk[] = []
  const tagPattern =
    /<!--[\s\S]*?-->|<\/\s*([A-Za-z][\w.-]*)\s*>|<([A-Za-z][\w.-]*)((?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*)?)>/g
  let lastIndex = 0
  for (const match of source.matchAll(tagPattern)) {
    const index = match.index ?? 0
    if (index > lastIndex) {
      chunks.push({ kind: 'text', text: source.slice(lastIndex, index) })
    }
    lastIndex = index + match[0].length
    if (match[0].startsWith('<!--')) {
      chunks.push({ kind: 'comment' })
      continue
    }
    if (match[1] !== undefined) {
      chunks.push({ kind: 'close', name: match[1] })
      continue
    }
    const name = match[2]!
    let rawAttrs = match[3] ?? ''
    const trimmed = rawAttrs.trimEnd()
    let selfClosing = false
    if (trimmed.endsWith('/')) {
      selfClosing = true
      rawAttrs = trimmed.slice(0, -1)
    }
    const props = parseAttributes(rawAttrs)
    chunks.push({
      kind: selfClosing ? 'selfclose' : 'open',
      name,
      props,
    })
  }
  if (lastIndex < source.length) {
    chunks.push({ kind: 'text', text: source.slice(lastIndex) })
  }
  return chunks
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
      if (unit.type === 'link' || unit.type === 'emphasis' || unit.type === 'strong') {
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
    | { kind: 'emphasis' | 'strong'; children: InlineUnit[] }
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
      const props = chunk.props ?? {}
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
        break
    }
  }

  if (frames.length > 0) {
    diagnostic('INVALID_COMPONENT_MARKUP', 'Unclosed component or inline markup', path)
  }
  return root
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
  const source = markdown.replace(/\r\n/g, '\n')
  const tokens = md.parse(source, {})
  return convertTokens(tokens, path)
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
        const units = convertTokens(md.parse(chunk.text, {}), path)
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
      const props = chunk.props ?? {}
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
      default:
        index += 1
        break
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
      if (unit.type === 'emphasis' || unit.type === 'strong') {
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
      if (unit.type === 'link' || unit.type === 'emphasis' || unit.type === 'strong') {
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
    } else if (unit.type === 'component') {
      visitor(unit.name, unit.props)
      walkRenderUnits(unit.children, visitor)
    }
  }
}
