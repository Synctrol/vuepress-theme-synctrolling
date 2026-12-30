import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const readStyle = (name: string) =>
  readFileSync(resolve('src/client/styles', name), 'utf8')

describe('design tokens and CSS contracts', () => {
  it('locks fixed dark mode and hardcoded typography roles', () => {
    const tokens = readStyle('tokens.css')
    expect(tokens).toContain('color-scheme: dark')
    expect(tokens).not.toMatch(/data-theme=['"]light['"]/)
    expect(tokens).toContain('--syn-font-size-display: 3rem')
    expect(tokens).toContain('--syn-font-size-heading: 1.5rem')
    expect(tokens).toContain('--syn-font-size-body: 1rem')
    expect(tokens).toContain('--syn-font-size-nav: 1rem')
    expect(tokens).toContain('--syn-font-size-meta: 0.75rem')
    expect(tokens).not.toMatch(/--fs-(display|heading|body|nav|meta)/)
    for (const file of [
      'background.css',
      'components.css',
      'shell.css',
      'release.css',
      'news.css',
      'article.css',
      'media.css',
      'typography.css',
    ]) {
      const css = readStyle(file)
      expect(css, file).not.toMatch(/var\(--fs-/)
      expect(css, file).not.toMatch(/calc\(var\(--fs-/)
    }
    expect(tokens).toContain('--fw-display: 200')
    expect(tokens).toContain('--fw-heading: 300')
    expect(tokens).toContain('--fw-body: 400')
    expect(tokens).toContain('--fw-nav: 400')
    expect(tokens).toContain('--fw-meta: 600')
    expect(tokens).toContain("'Plus Jakarta Sans'")
    expect(tokens).toContain("'Noto Sans SC'")
    expect(tokens).not.toContain('Archivo Black')
  })

  it('derives all non-token UI colors from the four palette slots', () => {
    for (const file of [
      'background.css',
      'components.css',
      'shell.css',
      'release.css',
      'news.css',
      'article.css',
      'media.css',
      'typography.css',
    ]) {
      const css = readStyle(file)
      expect(css, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    }
    const tokens = readStyle('tokens.css')
    expect(tokens).toContain('--palette-base')
    expect(tokens).toContain('--base-rgb')
    expect(tokens).toContain('color-mix(in srgb')
  })

  it('implements the fixed right rail and shared component specs', () => {
    const tokens = readStyle('tokens.css')
    expect(tokens).toContain('--syn-rail-width: 240px')
    const shell = readStyle('shell.css')
    expect(shell).toContain('width: var(--syn-rail-width)')
    expect(shell).toContain('rgba(var(--base-rgb), 0.42)')
    expect(tokens).toMatch(/--panel:\s*rgba\(var\(--base-rgb\), 0\.54\)/)
    expect(shell).toMatch(/\.syn-drawer\s*\{[^}]*background: rgba\(var\(--base-rgb\), 0\.5\);/)
    expect(shell).toMatch(/\.syn-drawer__panel\s*\{[^}]*background: rgba\(var\(--base-rgb\), 0\.66\);/)
    expect(shell).toMatch(/\.syn-latest-box\s*\{[^}]*background: rgba\(var\(--base-rgb\), 0\.5\);/)
    expect(shell).toMatch(/\.syn-latest-box:hover\s*\{[^}]*background: rgba\(var\(--surface-rgb\), 0\.58\);/)
    expect(shell).toContain('backdrop-filter: blur(14px)')
    expect(shell).toContain('left: 0')
    expect(shell).toMatch(/\.syn-nav--rail a\.is-active\s*\{[^}]*text-shadow: none/)
    expect(shell).toMatch(/\.syn-brand-mark\s*\{[^}]*width: 128px;[^}]*height: 128px;/)
    expect(shell).toMatch(/\.syn-album-brand\s*\{[^}]*top: 60px;[^}]*right: 40px;[^}]*align-items: flex-end;[^}]*justify-content: center;[^}]*width: min\(420px, calc\(100vw - 40px\)\);[^}]*height: 110px;/)
    expect(shell).not.toMatch(/\.syn-album-brand\s*\{[^}]*filter:/)
    expect(shell).toMatch(/\.syn-album-brand\[data-logo-effect='dark'\]\s*\{[^}]*drop-shadow\(0 2px 10px rgba\(var\(--base-rgb\), 0\.55\)\)/)
    expect(shell).toMatch(/\.syn-album-brand\.is-scrolled\[data-logo-effect='dark'\]\s*\{[^}]*drop-shadow\(0 4px 10px rgba\(var\(--base-rgb\), 0\.92\)\)/)
    expect(shell).not.toMatch(/\.syn-album-brand\.is-scrolled\s*\{/)
    expect(shell).not.toMatch(/\.syn-app\[data-logo-effect='(?:dark|none)'\]/)
    expect(shell).toMatch(/\.syn-album-site-logo\s*\{[^}]*top: 58px;[^}]*right: 0;[^}]*justify-content: center;[^}]*width: var\(--syn-rail-width\);/)
    expect(shell).toMatch(/\.syn-album-brand__logo\s*\{[^}]*width: 100%;[^}]*height: 100%;[^}]*object-fit: contain;[^}]*object-position: right center;/)
    expect(shell).toMatch(/\.syn-album-brand__title\s*\{[^}]*align-self: stretch;[^}]*width: 100%;[^}]*text-align: right;/)
    expect(shell).toContain('.syn-album-brand.is-scrolled')
    expect(shell).toContain('.syn-album-brand-scrim')
    expect(shell).toMatch(/\.syn-album-brand-scrim\s*\{[^}]*linear-gradient\(/)
    expect(shell).toContain(".syn-app[data-album='true'] .syn-mobile-header__brand")
    expect(shell).not.toContain(".syn-app[data-album='true'] .syn-drawer__brand")
    expect(shell).toContain('.syn-album-brand.is-site-preview')
    expect(shell).toContain('.syn-album-site-logo.is-visible')
    expect(shell).toContain(".syn-album-brand[data-logo-effect='light']")
    expect(shell).toMatch(/\.syn-album-brand\[data-logo-effect='light'\]\s*\{[^}]*drop-shadow\(0 0 8px rgba\(var\(--highlight-rgb\), 0\.92\)\)/)
    expect(shell).toMatch(/\.syn-album-brand\.is-scrolled\[data-logo-effect='light'\]\s*\{[^}]*drop-shadow\(0 0 9px rgba\(var\(--highlight-rgb\), 0\.98\)\)/)
    expect(shell).toMatch(/\.syn-app\[data-logo-effect='light'\] \.syn-rail\s*\{[^}]*color-mix\([^}]*var\(--palette-surface\)[^}]*var\(--palette-highlight\)\) 58%,/)
    expect(shell).toMatch(/\.syn-app\[data-logo-effect='light'\] \.syn-mobile-header\s*\{[^}]*\) 62%,/)
    expect(shell).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-mobile-header\s*\{[^}]*background: rgba\(var\(--base-rgb\), 0\.5\);/)
    expect(shell).toMatch(/\.syn-app\[data-logo-effect='light'\] \.syn-album-brand-scrim\s*\{[^}]*rgba\(var\(--highlight-rgb\), 0\.68\)/)
    expect(shell).toMatch(/\.syn-drawer__bottom \.syn-language-switcher__icon\s*\{[^}]*width: 1rem;[^}]*height: 1rem;/)
    expect(shell).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-album-brand\s*\{[^}]*top: 20px;[^}]*right: 18px;[^}]*z-index: 45;[^}]*width: min\(320px, calc\(100vw - 88px\)\);[^}]*height: 100px;/)
    expect(shell).toMatch(/\.syn-socials__icon\s*\{[^}]*background-color: currentColor;[^}]*mask-image: var\(--syn-social-icon\)/)
    expect(shell).toMatch(/\.syn-socials__link:hover\s*\{[^}]*color: var\(--blue-400\)/)
    expect(shell).toMatch(/\.syn-brand-mark--mobile\s*\{[^}]*width: 80px;[^}]*height: 24px;/)
    expect(shell).toMatch(/\.syn-drawer__panel\s*\{[^}]*padding: 0 18px 32px;/)
    expect(shell).toMatch(/\.syn-drawer__head\s*\{[^}]*height: var\(--syn-mobile-header-height\);/)
    expect(shell).toMatch(/\.syn-drawer__bottom \.syn-socials__icon\s*\{[^}]*width: 1rem;[^}]*height: 1rem;/)
    expect(shell).toMatch(/\.syn-drawer__bottom \.syn-language-switcher\s*\{[^}]*font-size: 1rem;/)
    expect(shell).toMatch(/\.syn-nav-footer\s*\{[^}]*display: flex;[^}]*flex-direction: column;[^}]*align-items: flex-end;/)
    expect(shell).toMatch(/\.syn-nav-footer__content\s*\{[^}]*display: flex;[^}]*flex-direction: column;[^}]*align-items: flex-end;[^}]*gap: 18px;/)
    expect(shell).toMatch(/\.syn-nav-footer__content p\s*\{[^}]*line-height: calc\(var\(--syn-font-size-meta\) \+ 0\.2rem\);/)
    expect(shell).toMatch(/\.syn-nav-footer \.syn-divider\s*\{[^}]*width: 80px;[^}]*height: 1px;[^}]*margin: 0;/)
    expect(shell).toMatch(/\.syn-nav-footer__content:has\(p\) \.syn-divider\s*\{[^}]*margin: 0\.18125rem 0;/)
    expect(shell).toMatch(/\.syn-drawer__bottom \.syn-nav-footer \.syn-divider\s*\{[^}]*width: 144px;/)
    expect(shell).toMatch(/\.syn-drawer__bottom \.syn-nav-footer,\s*\n\s*\.syn-drawer__bottom \.syn-nav-footer__content\s*\{[^}]*gap: 16px;/)
    expect(shell).not.toContain('.syn-rail__sep')
    expect(shell).toMatch(/\.syn-hero__bottom\s*\{[^}]*flex-wrap: wrap;/)
    expect(shell).toMatch(/\.syn-hero__brand\s*\{[^}]*width: 100%;[^}]*max-width: 486px;[^}]*min-width: 0;[^}]*flex-shrink: 0;/)
    expect(shell).toMatch(/\.syn-hero__text-brand\s*\{[^}]*width: 100%;[^}]*max-width: 486px;[^}]*height: auto;[^}]*aspect-ratio: 354 \/ 130;/)
    expect(shell).toMatch(/\.syn-latest-box\s*\{[^}]*width: 430px;[^}]*max-width: 100%;[^}]*flex-shrink: 0;/)
    expect(shell).not.toMatch(/\.syn-latest-box\s*\{[^}]*margin-left: auto;/)
    expect(shell).toMatch(/\.syn-chapter--releases\s*\{[^}]*margin-top: 30vh;/)
    expect(shell).toMatch(/@media \(max-width: 1199px\)[\s\S]*\.syn-hero__text-brand,\s*\n\s*\.syn-latest-box\s*\{[^}]*width: min\(430px, 100%\);/)
    expect(shell).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-chapter--releases\s*\{[^}]*margin-top: 14vh;/)
    expect(shell).toContain('.syn-drawer-fade-enter-active')
    expect(shell).toContain('.syn-drawer-fade-leave-to')
    expect(shell).toContain('@media (max-width: 1199px)')
    expect(shell).toMatch(/@media \(max-width: 1199px\)[\s\S]*\.syn-hero__bottom\s*\{[^}]*flex-direction: column;/)
    expect(shell).toMatch(/@media \(max-width: 1199px\)[\s\S]*\.syn-home-releases\s*\{[^}]*repeat\(3, minmax\(0, 1fr\)\)/)
    expect(shell).toMatch(/\.syn-home-news\s*\{[^}]*max-width: var\(--syn-content-width\);/)
    expect(shell).toMatch(/\.syn-home-about\s*\{[^}]*max-width: var\(--syn-content-width\);/)
    expect(shell).toMatch(/\.syn-home-news-foot\s*\{[^}]*max-width: var\(--syn-content-width\);/)

    expect(shell).toContain('.syn-app.is-initial-album')
    expect(shell).toMatch(/\.syn-page-enter-active,\s*\n\.syn-page-leave-active\s*\{[^}]*transition: opacity 0\.2s ease;/)
    expect(shell).toMatch(/\.syn-page-enter-from,\s*\n\.syn-page-leave-to\s*\{[^}]*opacity: 0;/)
    expect(shell).toMatch(/\.syn-home-tile\.is-all \.syn-cover img\.syn-img\s*\{[^}]*filter:/)
    expect(tokens).toContain('--syn-route-loader-error:')
    expect(shell).toMatch(/\.syn-route-loader\s*\{[^}]*z-index: 70;[^}]*width: 30px;[^}]*height: 30px;/)
    expect(shell).toMatch(/\.syn-route-loader\s*\{[^}]*var\(--palette-highlight\) 40%/)
    expect(shell).toMatch(
      /filter:\s*drop-shadow\(0 1px 2px rgba\(var\(--base-rgb\), 0\.9\)\)\s*drop-shadow\(0 3px 8px rgba\(var\(--base-rgb\), 0\.7\)\);/,
    )
    expect(shell).not.toMatch(/\.syn-route-loader\s*\{[^}]*top:/)
    expect(shell).not.toMatch(/\.syn-route-loader\s*\{[^}]*left:/)
    expect(shell).toMatch(/\.syn-route-loader\.is-loading\s*\{[^}]*syn-route-loader-enter/)
    expect(shell).toMatch(/@keyframes syn-route-loader-enter/)
    expect(shell).toMatch(/\.syn-route-loader\.is-leaving\s*\{[^}]*animation: syn-route-loader-leave 0\.22s ease-out forwards;/)
    expect(shell).toMatch(/@keyframes syn-route-loader-leave/)
    expect(shell).toMatch(/\.syn-route-loader__track,\s*\n\.syn-route-loader__arc\s*\{[^}]*stroke-width: 6;/)
    expect(shell).toMatch(/\.syn-route-loader__arc\s*\{[^}]*stroke-linecap: round;[^}]*stroke-dasharray: 22 100;[^}]*syn-route-loader-fill/)
    expect(shell).toMatch(/\.syn-route-loader\.is-error \.syn-route-loader__arc\s*\{[^}]*stroke-dasharray: 100 100;[^}]*animation: none;/)
    expect(shell).toMatch(
      /@keyframes syn-route-loader-fill\s*\{[\s\S]*stroke-dasharray: 22 100;[\s\S]*stroke-dasharray: 87 100;/,
    )
    expect(shell).toMatch(/\.syn-route-loader\.is-error\s*\{[^}]*var\(--syn-route-loader-error\)[^}]*syn-route-loader-shake/)
    expect(shell).toMatch(/@keyframes syn-route-loader-shake/)
    expect(shell).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.syn-route-loader__arc\s*\{[^}]*animation: none;/)
    const components = readStyle('components.css')
    expect(components).toContain('.syn-button__arrow')
    expect(components).toContain('.syn-button-group')
    expect(components).toMatch(/\.syn-button-group\s*\{[^}]*border-top: 1px solid var\(--line-strong\);[^}]*border-left: 1px solid var\(--line-strong\);/)
    expect(components).toContain('.syn-badge')
    expect(components).toMatch(/\.syn-member\s*\{[^}]*display: grid;[^}]*grid-template-columns: 112px minmax\(0, 1fr\);/)
    expect(components).toMatch(/\.syn-member::after\s*\{[^}]*height: 2px;[^}]*background: var\(--blue-400\);/)
    expect(components).toMatch(/\.syn-member__avatar\s*\{[^}]*width: 112px;[^}]*height: 112px;/)
    expect(components).toMatch(/\.syn-social\s*\{[^}]*width: 32px;[^}]*height: 32px;[^}]*border: 1px solid var\(--line\);/)
    expect(components).toMatch(/\.syn-social:hover,\s*\n\.syn-social:focus-visible\s*\{[^}]*background: var\(--blue-400\);/)
    expect(components).toMatch(/\.syn-social__icon\s*\{[^}]*background-color: currentColor;[^}]*mask-image: var\(--syn-social-icon\)/)
    expect(components).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-member\s*\{[^}]*grid-template-columns: 78px minmax\(0, 1fr\);/)
    expect(components).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-member__avatar\s*\{[^}]*width: 78px;[^}]*height: 78px;/)
    expect(components).toMatch(/\.syn-tabview__tab\.is-active::after/)
    expect(components).toMatch(/\.syn-online-player__activate/)
    expect(components).toMatch(/\.syn-online-player__loading/)
    expect(components).toMatch(/\.syn-online-player__spinner/)
    expect(components).toContain(".syn-online-player[data-state='ready'] .syn-online-player__frame")
    const media = readStyle('media.css')
    expect(media).toContain('.syn-img.is-pending')
    expect(media).toContain('@keyframes syn-media-shimmer')
    expect(media).toContain('content-visibility: auto')
    expect(media).toContain('prefers-reduced-motion: reduce')

    const news = readStyle('news.css')
    expect(news).toMatch(/\.syn-news-row:hover\s*\{[^}]*padding-left: 14px/)
    expect(news).toMatch(/\.syn-pagination/)
  })

  it('defines fixed card and media background transitions with reduced-motion support', () => {
    const blob = readStyle('background.css')
    expect(blob).toMatch(/\.syn-bg-overlay \.syn-bg-media\s*\{[^}]*top: 0;[^}]*left: calc\(-1 \* var\(--syn-rail-width\)\);[^}]*width: calc\(100% \+ var\(--syn-rail-width\)\);[^}]*height: 100%;[^}]*transform: none;/)
    expect(blob).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-bg-overlay \.syn-bg-media\s*\{[^}]*left: 0;[^}]*width: 100%;/)
    expect(blob).not.toMatch(/\.syn-bg-overlay \.syn-bg-media\s*\{[^}]*scale\(/)

    const background = readStyle('background.css')
    expect(background).toContain('.syn-bg-veil')
    expect(background).toContain('prefers-reduced-motion: reduce')
    expect(background).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.syn-bg-overlay \.syn-bg-poster\s*\{[^}]*transition: none;/)
    const shell = readStyle('shell.css')
    expect(shell).toContain('.syn-latest-box')
    expect(shell).toContain('.syn-home-releases')
    expect(shell).toContain('prefers-reduced-motion: reduce')
    const release = readStyle('release.css')
    expect(release).not.toContain('.syn-album-hero::before')
    expect(release).toMatch(/\.syn-album-body\s*\{[^}]*background: transparent;/)
    expect(release).not.toContain('.syn-album-cover:hover')
    expect(release).not.toContain('scale(1.2)')
    expect(release).toMatch(/\.syn-album-cover\s*\{[^}]*box-shadow:/)
    expect(release).toMatch(/\.syn-album-hero__meta\s*\{[^}]*container-type: inline-size;/)
    expect(release).toMatch(/\.syn-album-hero__meta h1\s*\{[^}]*font-size: clamp\(1\.5rem, 9cqi, 5\.5rem\);[^}]*line-height: 1\.15;/)
    expect(release).toMatch(/\.syn-album-hero__meta\s*\{[^}]*text-shadow:/)
    expect(release).toMatch(/\.syn-album-hero__meta-end\s*\{[^}]*display: flex;[^}]*flex-direction: column-reverse;[^}]*align-items: flex-end;/)
    expect(release).toMatch(/\.syn-album-hero__date,\s*\n\.syn-album-hero__catalog-number\s*\{[^}]*font-size: var\(--syn-font-size-meta\);[^}]*white-space: nowrap;/)
    expect(release).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-album-hero__meta-end\s*\{[^}]*flex-direction: row;[^}]*align-items: center;/)
    expect(release).toMatch(/@media \(max-width: 900px\)[\s\S]*\.syn-album-hero__catalog-number::before\s*\{[^}]*content: '·';/)
    expect(release).not.toContain('.syn-album-track:hover')
    expect(release).toMatch(/\.syn-album-track__title\s*\{[^}]*flex-basis: 100%;/)
    expect(release).toMatch(/\.syn-album-track__desc\s*\{[^}]*flex-basis: auto;/)
    expect(release).toMatch(/\.syn-album-track__duration\s*\{[^}]*align-self: center;/)
    expect(release).toMatch(/\.syn-album-body \.syn-content\s*\{[^}]*max-width: var\(--syn-content-width\);/)
    expect(release).toMatch(/@media \(max-width: 1199px\)[\s\S]*\.syn-release-grid[\s\S]*repeat\(3, minmax\(0, 1fr\)\)/)
    expect(readStyle('news.css')).toMatch(/\.syn-news-list\s*\{[^}]*max-width: var\(--syn-content-width\);/)
    expect(readStyle('article.css')).toMatch(/\.syn-content\s*\{[^}]*max-width: var\(--syn-content-width\);/)
    expect(readStyle('article.css')).toContain('.syn-content a:not(.syn-button):not(.syn-social)')
    expect(readStyle('article.css')).toContain('.syn-content a:not(.syn-button):not(.syn-social):hover')
    expect(readStyle('article.css')).toMatch(/\.syn-article-body\s*\{[^}]*max-width: var\(--syn-content-width\);/)
    const layout = readFileSync(
      resolve('src/client/layouts/Layout.vue'),
      'utf8',
    )
    expect(layout).toContain(':scroll-veil="isHome || isAlbum"')
    expect(layout).toContain('<RouteLoader />')
  })
})
