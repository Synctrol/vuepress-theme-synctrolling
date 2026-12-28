import { joinPublicPath } from '../shared/route-path.js'
import type { BuildUrlLayersInput, UrlLayers } from '../shared/route-types.js'
import { assertSiteUrl } from './site-url.js'

export function buildUrlLayers(input: BuildUrlLayersInput): UrlLayers {
  const siteUrl = assertSiteUrl(input.siteUrl)
  const pathSuffix = input.pathSuffix
  const routePath = pathSuffix === '' ? '/' : pathSuffix
  const publicPath = joinPublicPath(input.base, routePath)
  const decodedRoutePath = decodeURI(routePath)

  return {
    routePath,
    outputPath:
      decodedRoutePath === '/'
        ? 'index.html'
        : `${decodedRoutePath.slice(1)}index.html`,
    publicPath,
    absoluteUrl: `${siteUrl}${publicPath}`,
  }
}
