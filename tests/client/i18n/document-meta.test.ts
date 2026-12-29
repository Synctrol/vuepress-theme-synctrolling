import { beforeEach, describe, expect, it } from 'vitest'
import { applyDocumentLocale } from '../../../src/client/i18n/document-meta'
import { makeHomeData, makeTheme } from '../helpers/context'

describe('applyDocumentLocale', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.title = ''
  })

  it('writes raw metadata values through the DOM without double escaping', () => {
    const theme = makeTheme()
    const data = makeHomeData(theme)
    const title = 'Alato "ef" & <中文>'
    const description = `描述 "quoted" & <tag> 'single'`
    data.meta.locales.zh = {
      ...data.meta.locales.zh!,
      title,
      description,
    }
    data.locales.zh!.title = title
    data.locales.zh!.description = description

    const existing = document.createElement('meta')
    existing.setAttribute('name', 'description')
    existing.setAttribute('content', 'stale')
    document.head.appendChild(existing)

    applyDocumentLocale({ theme, data, locale: 'zh', titleFallback: 'fallback' })

    expect(document.title).toBe(title)
    expect(
      document.querySelector('meta[name="description"]')?.getAttribute('content'),
    ).toBe(description)
    expect(
      document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
    ).toBe(title)
    expect(
      document
        .querySelector('meta[property="og:description"]')
        ?.getAttribute('content'),
    ).toBe(description)
  })
})
