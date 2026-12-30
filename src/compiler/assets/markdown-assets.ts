import { fail } from '../diagnostics.js'
import {
  compileMarkdownToRenderUnitsCached,
  tokenizeMarkdownCached,
} from '../content/markdown-to-render-units.js'
import type {
  ComponentProps,
  InlineUnit,
  RenderUnit,
} from '../../shared/render-unit.js'
import { COMPONENT_PROP_SPECS } from '../content/component-schema.js'
import { isPackageAssetPath, parseAssetReference, type AssetReference } from './asset-ref.js'

// Quoted or unquoted: ./ ../ / relatives, plus bare package assets/ refs
const RAW_HTML_RELATIVE_ATTR_RE =
  /\b(?:src|href|poster)\s*=\s*(?:(["'])(?<quoted>(?:\.\.?\/|\/|assets\/)[^"']*)\1|(?<unquoted>(?:\.\.?\/|\/|assets\/)[^\s>"']*))/gi

// PascalCase Vue component tags (Button, ButtonGroup, ...) are not raw
// HTML; their props may carry root-absolute hrefs. Strip tag lines before
// scanning so component props never trip the raw-HTML asset guard.
const VUE_COMPONENT_TAG_RE =
  /<\/?[A-Z][\w]*(?:\s+(?:"[^"]*"|'[^']*'|[^>"'])*)?\s*\/?>/g

/** Only package asset paths enter the content pipeline. */
function isPackageAssetTarget(target: string): boolean {
  if (!target) return false
  return isPackageAssetPath(parseAssetReference(target).path)
}

function collectComponentRefs(
  name: string,
  props: ComponentProps,
  refs: AssetReference[],
): void {
  const specs = COMPONENT_PROP_SPECS[name]
  if (specs === undefined) return
  for (const [key, value] of Object.entries(props)) {
    if (typeof value !== 'string') continue
    const spec = Object.hasOwn(specs, key) ? specs[key] : undefined
    if (spec?.type !== 'asset' && spec?.type !== 'link') continue
    if (!isPackageAssetTarget(value)) continue
    addRef(value, refs)
  }
}

function addRef(raw: string, refs: AssetReference[]): void {
  if (!isPackageAssetTarget(raw)) return
  const reference = parseAssetReference(raw)
  if (!refs.some((item) => item.path === reference.path)) {
    refs.push(reference)
  }
}

function collectInlineRefs(
  inline: readonly InlineUnit[],
  refs: AssetReference[],
): void {
  for (const unit of inline) {
    switch (unit.type) {
      case 'image':
        addRef(unit.src, refs)
        break
      case 'link':
        addRef(unit.href, refs)
        collectInlineRefs(unit.children, refs)
        break
      case 'emphasis':
      case 'strong':
      case 'strikethrough':
        collectInlineRefs(unit.children, refs)
        break
      case 'component':
        collectComponentRefs(unit.name, unit.props, refs)
        collectInlineRefs(unit.inlineChildren, refs)
        break
      default:
        break
    }
  }
}

function collectRenderUnitRefs(
  units: readonly RenderUnit[],
  refs: AssetReference[],
): void {
  for (const unit of units) {
    switch (unit.type) {
      case 'paragraph':
      case 'heading':
        collectInlineRefs(unit.children, refs)
        break
      case 'blockquote':
        collectRenderUnitRefs(unit.children, refs)
        break
      case 'list':
        for (const item of unit.items) collectRenderUnitRefs(item, refs)
        break
      case 'table':
        for (const cell of unit.head) collectInlineRefs(cell, refs)
        for (const row of unit.rows) {
          for (const cell of row) collectInlineRefs(cell, refs)
        }
        break
      case 'component':
        collectComponentRefs(unit.name, unit.props, refs)
        collectRenderUnitRefs(unit.children, refs)
        break
      default:
        break
    }
  }
}

export function extractMarkdownAssetReferences(
  body: string,
  options: { path?: string } = {},
): AssetReference[] {
  const units = compileMarkdownToRenderUnitsCached(body, options)
  const refs: AssetReference[] = []
  collectRenderUnitRefs(units, refs)
  return refs
}

export interface MarkdownMediaReference extends AssetReference {
  role: 'avatar' | 'embedded'
}

function addMediaRef(
  raw: string,
  role: MarkdownMediaReference['role'],
  refs: MarkdownMediaReference[],
): void {
  if (!isPackageAssetTarget(raw)) return
  const reference = parseAssetReference(raw)
  if (
    refs.some(
      (item) => item.path === reference.path && item.role === role,
    )
  ) {
    return
  }
  refs.push({ ...reference, role })
}

function collectComponentMediaRefs(
  name: string,
  props: ComponentProps,
  refs: MarkdownMediaReference[],
): void {
  const specs = COMPONENT_PROP_SPECS[name]
  if (specs === undefined) return
  for (const [key, value] of Object.entries(props)) {
    if (typeof value !== 'string') continue
    const spec = Object.hasOwn(specs, key) ? specs[key] : undefined
    if (spec?.type !== 'asset') continue
    const role =
      name === 'Member' && key === 'avatar' ? 'avatar' : 'embedded'
    addMediaRef(value, role, refs)
  }
}

function collectInlineMediaRefs(
  inline: readonly InlineUnit[],
  refs: MarkdownMediaReference[],
): void {
  for (const unit of inline) {
    switch (unit.type) {
      case 'image':
        addMediaRef(unit.src, 'embedded', refs)
        break
      case 'link':
        collectInlineMediaRefs(unit.children, refs)
        break
      case 'emphasis':
      case 'strong':
      case 'strikethrough':
        collectInlineMediaRefs(unit.children, refs)
        break
      case 'component':
        collectComponentMediaRefs(unit.name, unit.props, refs)
        collectInlineMediaRefs(unit.inlineChildren, refs)
        break
      default:
        break
    }
  }
}

function collectRenderUnitMediaRefs(
  units: readonly RenderUnit[],
  refs: MarkdownMediaReference[],
): void {
  for (const unit of units) {
    switch (unit.type) {
      case 'paragraph':
      case 'heading':
        collectInlineMediaRefs(unit.children, refs)
        break
      case 'blockquote':
        collectRenderUnitMediaRefs(unit.children, refs)
        break
      case 'list':
        for (const item of unit.items) collectRenderUnitMediaRefs(item, refs)
        break
      case 'table':
        for (const cell of unit.head) collectInlineMediaRefs(cell, refs)
        for (const row of unit.rows) {
          for (const cell of row) collectInlineMediaRefs(cell, refs)
        }
        break
      case 'component':
        collectComponentMediaRefs(unit.name, unit.props, refs)
        collectRenderUnitMediaRefs(unit.children, refs)
        break
      default:
        break
    }
  }
}

export function extractMarkdownMediaReferences(
  body: string,
  options: { path?: string } = {},
): MarkdownMediaReference[] {
  const units = compileMarkdownToRenderUnitsCached(body, options)
  const refs: MarkdownMediaReference[] = []
  collectRenderUnitMediaRefs(units, refs)
  return refs
}

export function extractMarkdownAssetRefs(
  body: string,
  options: { path?: string } = {},
): string[] {
  return extractMarkdownAssetReferences(body, options).map(
    (reference) => reference.path,
  )
}

export function assertNoRawHtmlRelativeAssets(
  body: string,
  markdownPath: string,
): void {
  const tokens = tokenizeMarkdownCached(body, { path: markdownPath })
  const rawHtml: string[] = []
  for (const token of tokens) {
    if (token.type === 'html_block') {
      rawHtml.push(token.content)
    } else if (token.type === 'inline') {
      for (const child of token.children ?? []) {
        if (child.type === 'html_inline') rawHtml.push(child.content)
      }
    }
  }
  for (const fragment of rawHtml) {
    const withoutComponentTags = fragment.replace(VUE_COMPONENT_TAG_RE, '')
    RAW_HTML_RELATIVE_ATTR_RE.lastIndex = 0
    const match = RAW_HTML_RELATIVE_ATTR_RE.exec(withoutComponentTags)
    if (!match) continue
    const value =
      match.groups?.quoted ?? match.groups?.unquoted ?? match[2] ?? match[3] ?? ''
    fail({
      severity: 'error',
      code: 'ASSET_RAW_HTML_RELATIVE',
      message: `Raw HTML relative asset attributes are not allowed (${value}). Use Markdown image/link syntax so assets enter the package pipeline.`,
      path: markdownPath,
    })
  }
}
