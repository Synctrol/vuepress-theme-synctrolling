import { describe, expect, it } from 'vitest'
import { buildSynctrolHeadConfig } from '../../../src/shared/document-head'
import { makeHomeData, makeTheme } from '../helpers/context'

describe('buildSynctrolHeadConfig', () => {
  it('builds one complete localized head from the active locale variant', () => {
    const theme = makeTheme()
    const data = makeHomeData(theme)
    const zh = buildSynctrolHeadConfig({ data, locale: 'zh', theme })
    const en = buildSynctrolHeadConfig({ data, locale: 'en', theme })

    const titles = (head: typeof zh) =>
      head.filter(([tag]) => tag === 'title').map((entry) => entry[2])
    expect(titles(zh)).toEqual(['首页'])
    expect(titles(en)).toEqual(['Home'])
    const descriptions = (head: typeof zh) =>
      head
        .filter(
          ([tag, attrs]) =>
            tag === 'meta' && attrs.name === 'description',
        )
        .map((entry) => entry[1].content)
    expect(descriptions(zh)).toEqual(['中文首页'])
    expect(descriptions(en)).toEqual(['English home'])
    expect(
      zh.filter(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.property === 'og:locale',
      ),
    ).toHaveLength(1)
    expect(
      en.filter(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.property === 'og:locale',
      )[0]?.[1].content,
    ).toBe('en-US')
    expect(
      zh.some(
        ([tag]) => tag === 'script',
      ),
    ).toBe(true)
    expect(
      zh.some(
        ([tag]) => tag === 'style',
      ),
    ).toBe(true)
  })

  it('builds safe fallback head for 404 pages', () => {
    const theme = makeTheme()
    const head = buildSynctrolHeadConfig({
      data: undefined,
      locale: 'en',
      theme,
    })
    expect(
      head.find(([tag]) => tag === 'title')?.[2],
    ).toBe('PAGE NOT FOUND')
    expect(
      head.some(
        ([tag, attrs]) =>
          tag === 'meta' &&
          attrs.name === 'description' &&
          attrs.content === '',
      ),
    ).toBe(true)
  })
})
