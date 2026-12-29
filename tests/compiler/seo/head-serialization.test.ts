import { renderHead } from '@vuepress/utils'
import { Window } from 'happy-dom'
import { describe, expect, it } from 'vitest'
import { serializeHeadTags } from '../../../src/compiler/seo/serialize-head'
import {
  escapeSsrHead,
  serializeJsonForScript,
} from '../../../src/shared/html-head'
import type { PageSeo } from '../../../src/shared/seo/types'

const title = 'Alato "ef" & <a fairy tale> — 中文 `x`'
const description = `描述 "quoted" & <tag> 'single' 日本語`
const jsonLdName = 'Artist </script><script>alert("x")</script> & <b>中文</b>'

function pageSeo(): PageSeo {
  return {
    title,
    description,
    canonicalUrl: 'https://example.com/releases/demo/?a=1&b=2',
    lang: 'zh-CN',
    robots: 'index,follow',
    openGraph: {
      type: 'website',
      title,
      description,
      url: 'https://example.com/releases/demo/',
      image: 'https://example.com/assets/cover.webp',
      locale: 'zh-CN',
    },
    hreflang: [
      { hreflang: 'zh-CN', href: 'https://example.com/releases/demo/' },
      { hreflang: 'en-US', href: 'https://example.com/releases/demo/' },
    ],
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'MusicAlbum',
        name: jsonLdName,
        alternateName: `${jsonLdName} alternate`,
      },
    ],
  }
}

describe('SSR head serialization', () => {
  it('escapes HTML attributes and text while leaving the source head raw', async () => {
    const headTags = serializeHeadTags(pageSeo())
    const headConfig = headTags.map((tag) =>
      tag.text === undefined
        ? ([tag.tag, tag.attrs ?? {}] as [
            string,
            Record<string, string | boolean>,
          ])
        : ([tag.tag, tag.attrs ?? {}, tag.text] as [
            string,
            Record<string, string | boolean>,
            string,
          ]),
    )
    const ssrHead = escapeSsrHead(headConfig)

    expect(headConfig[0]).toEqual(['title', {}, title])
    expect(headConfig[1]?.[1]).toMatchObject({ content: description })

    const rendered = ssrHead.map((entry) =>
      renderHead(entry as Parameters<typeof renderHead>[0]),
    ).join('')
    expect(rendered).toContain(
      `content="描述 &quot;quoted&quot; &amp; &lt;tag&gt; &#39;single&#39; 日本語"`,
    )
    expect(rendered).toContain(
      `content="${title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')}"`,
    )
    expect(rendered).toContain('<title>')
    expect(rendered).not.toContain(`content="${title}"`)

    const window = new Window()
    window.document.write(
      `<!doctype html><html><head>${rendered}</head><body></body></html>`,
    )
    const document = window.document
    expect(document.title).toBe(title)
    expect(document.querySelectorAll('script')).toHaveLength(1)
    const script = document.querySelector('script[type="application/ld+json"]')
    expect(script).not.toBeNull()
    const parsed = JSON.parse(script?.textContent ?? '') as {
      name: string
      alternateName: string
    }
    expect(parsed.name).toBe(jsonLdName)
    expect(parsed.alternateName).toBe(`${jsonLdName} alternate`)
    const rawRendered = document.head.innerHTML
    expect(rawRendered).not.toContain('</script><script>')
    await window.happyDOM.close()
  })

  it('serializes JSON-LD escapes without double escaping parsed values', () => {
    const json = serializeJsonForScript({
      text: '</script> & <!-- --> \u2028\u2029 <b>中文</b>',
    })
    expect(json).not.toContain('</script>')
    expect(json).not.toContain('<')
    expect(JSON.parse(json)).toEqual({
      text: '</script> & <!-- --> \u2028\u2029 <b>中文</b>',
    })
    // Applying the SSR boundary again is idempotent for JSON-LD.
    const [entry] = escapeSsrHead([
      ['script', { type: 'application/ld+json' }, json],
    ])
    expect(entry?.[2]).toBe(json)
    expect(JSON.parse(entry?.[2] ?? '')).toEqual(JSON.parse(json))
  })
})
