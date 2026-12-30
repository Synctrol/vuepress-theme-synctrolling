import { isPackageAssetPath, parseAssetReference } from '../assets/asset-ref.js'
import { COMPONENT_PROP_SPECS } from './component-schema.js'
import type {
  ComponentProps,
  InlineUnit,
  LinkTarget,
  RenderUnit,
} from '../../shared/render-unit.js'
import { joinPublicPath } from '../../shared/route-path.js'
import { isSafeLinkHref } from '../../shared/url-policy.js'

export interface RenderLinkResolveContext {
  base: string
  knownRoutes: ReadonlySet<string>
  resolveContentAsset: (ref: string) => string | undefined
}

const DOWNLOAD_EXTENSION_RE =
  /\.(?:pdf|zip|rar|7z|tar|gz|png|apng|jpe?g|webp|gif|svg|mp3|wav|ogg|mp4|webm|xml|json|csv|txt|epub)$/i

function isExternalLike(value: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)
}

function appendSuffix(path: string, search: string, hash: string): string {
  return `${path}${search}${hash}`
}

function pathCandidates(...pathnames: string[]): string[] {
  const candidates = new Set<string>(pathnames)
  for (const pathname of pathnames) {
    try {
      candidates.add(decodeURI(pathname))
    } catch {
      // ignore invalid encoding
    }
  }
  return [...candidates]
}

function isKnownRoute(
  sourcePath: string,
  encodedPathname: string,
  knownRoutes: ReadonlySet<string>,
): boolean {
  return pathCandidates(sourcePath, encodedPathname).some((candidate) =>
    knownRoutes.has(candidate),
  )
}

function shouldDownloadPath(pathname: string): boolean {
  return DOWNLOAD_EXTENSION_RE.test(pathname)
}

function classifyRootOrRelativeLink(
  raw: string,
  context: RenderLinkResolveContext,
): LinkTarget {
  if (!isSafeLinkHref(raw)) {
    return { kind: 'fragment', href: raw }
  }
  if (isExternalLike(raw)) {
    return { kind: 'external', href: raw }
  }
  if (raw.startsWith('#') || raw.startsWith('?')) {
    return { kind: 'fragment', href: raw }
  }
  if (!raw.startsWith('/') || raw.startsWith('//')) {
    return { kind: 'route', href: raw }
  }
  const reference = parseAssetReference(raw)
  const pathname = reference.encodedPathname
  if (
    isKnownRoute(
      reference.sourcePath,
      reference.encodedPathname,
      context.knownRoutes,
    )
  ) {
    const routePath = appendSuffix(
      pathname,
      reference.search,
      reference.hash,
    )
    return {
      kind: 'route',
      href:
        joinPublicPath(context.base, pathname) +
        reference.search +
        reference.hash,
      routePath,
    }
  }
  const assetPath = joinPublicPath(context.base, pathname)
  return {
    kind: 'asset',
    href: appendSuffix(assetPath, reference.search, reference.hash),
    download: shouldDownloadPath(reference.sourcePath),
  }
}

export function classifyRenderLink(
  raw: string,
  context: RenderLinkResolveContext,
  options: { allowPackageAsset?: boolean } = {},
): LinkTarget {
  const value = raw.trim()
  const reference = parseAssetReference(value)
  if (
    options.allowPackageAsset !== false &&
    isPackageAssetPath(reference.sourcePath)
  ) {
    const resolved = context.resolveContentAsset(value)
    if (resolved !== undefined) {
      return {
        kind: 'asset',
        href: resolved,
        download: shouldDownloadPath(reference.sourcePath),
      }
    }
  }
  return classifyRootOrRelativeLink(value, context)
}

function resolveAssetValue(
  raw: string,
  context: RenderLinkResolveContext,
): string {
  const reference = parseAssetReference(raw)
  if (isPackageAssetPath(reference.sourcePath)) {
    return context.resolveContentAsset(raw) ?? raw
  }
  if (isExternalLike(raw) || raw.startsWith('#') || raw.startsWith('?')) {
    return raw
  }
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return appendSuffix(
      joinPublicPath(context.base, reference.encodedPathname),
      reference.search,
      reference.hash,
    )
  }
  return raw
}

function rewriteComponentLinkProps(
  name: string,
  props: ComponentProps,
  context: RenderLinkResolveContext,
): { props: ComponentProps; propTargets?: Record<string, LinkTarget> } {
  const specs = COMPONENT_PROP_SPECS[name]
  if (specs === undefined) return { props }
  const rewritten: ComponentProps = {}
  const propTargets: Record<string, LinkTarget> = {}
  let hasTarget = false
  for (const [key, value] of Object.entries(props)) {
    const spec = Object.hasOwn(specs, key) ? specs[key] : undefined
    if (typeof value !== 'string' || spec === undefined) {
      rewritten[key] = value
      continue
    }
    if (spec.type === 'asset') {
      const final = resolveAssetValue(value, context)
      rewritten[key] = final
      propTargets[key] = { kind: 'asset', href: final }
      hasTarget = true
      continue
    }
    if (spec.type === 'link') {
      const target = classifyRenderLink(value, context, {
        allowPackageAsset: true,
      })
      rewritten[key] = target.href
      propTargets[key] = target
      hasTarget = true
      continue
    }
    rewritten[key] = value
  }
  return hasTarget
    ? { props: rewritten, propTargets }
    : { props: rewritten }
}

export function resolveRenderUnitLinks(
  units: readonly RenderUnit[],
  context: RenderLinkResolveContext,
): RenderUnit[] {
  const mapInline = (inline: readonly InlineUnit[]): InlineUnit[] =>
    inline.map((unit) => {
      if (unit.type === 'link') {
        if (!isSafeLinkHref(unit.href)) {
          return { ...unit, children: mapInline(unit.children) }
        }
        const target = classifyRenderLink(unit.href, context, {
          allowPackageAsset: true,
        })
        return {
          ...unit,
          href: target.href,
          target,
          children: mapInline(unit.children),
        }
      }
      if (unit.type === 'image') {
        return { ...unit, src: resolveAssetValue(unit.src, context) }
      }
      if (
        unit.type === 'emphasis' ||
        unit.type === 'strong' ||
        unit.type === 'strikethrough'
      ) {
        return { ...unit, children: mapInline(unit.children) }
      }
      if (unit.type === 'component') {
        const rewritten = rewriteComponentLinkProps(
          unit.name,
          unit.props,
          context,
        )
        return {
          ...unit,
          props: rewritten.props,
          ...(rewritten.propTargets === undefined
            ? {}
            : { propTargets: rewritten.propTargets }),
          inlineChildren: mapInline(unit.inlineChildren),
        }
      }
      return unit
    })

  const mapBlocks = (blocks: readonly RenderUnit[]): RenderUnit[] =>
    blocks.map((unit) => {
      if (unit.type === 'paragraph' || unit.type === 'heading') {
        return { ...unit, children: mapInline(unit.children) }
      }
      if (unit.type === 'blockquote') {
        return { ...unit, children: mapBlocks(unit.children) }
      }
      if (unit.type === 'list') {
        return {
          ...unit,
          items: unit.items.map((item) => mapBlocks(item)),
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
        const rewritten = rewriteComponentLinkProps(
          unit.name,
          unit.props,
          context,
        )
        return {
          ...unit,
          props: rewritten.props,
          ...(rewritten.propTargets === undefined
            ? {}
            : { propTargets: rewritten.propTargets }),
          children: mapBlocks(unit.children),
        }
      }
      return unit
    })

  return mapBlocks(units)
}
