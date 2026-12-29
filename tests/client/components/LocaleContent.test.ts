import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, h } from 'vue'
import { Window } from 'happy-dom'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import LocaleContent from '../../../src/client/components/LocaleContent.vue'
import {
  SYNCTROL_CONTEXT_KEY,
  SYNCTROL_THEME_OPTIONS_KEY,
} from '../../../src/client/composables/keys'
import { compileMarkdownToRenderUnits } from '../../../src/compiler/content/markdown-to-render-units'
import { resolveRenderUnitLinks } from '../../../src/compiler/content/resolve-render-links'
import { makeContext, provideContext } from '../helpers/context'

const markdown = `| Name | Value |
| :--- | ---: |
| **A** | ~~old~~ |

<Accordion label="More" open="false">Body</Accordion>

<Figure src="/assets/example.webp" caption="A & B" />

<Divider/>
`

const units = compileMarkdownToRenderUnits(markdown)

describe('LocaleContent', () => {
  it('renders tables, strikethrough and typed component props on the client', () => {
    const context = makeContext()
    const wrapper = mount(LocaleContent, {
      props: { units },
      ...provideContext(context),
    })

    const table = wrapper.find('table')
    expect(table.exists()).toBe(true)
    expect(table.findAll('th')).toHaveLength(2)
    expect(table.find('th').attributes('style')).toContain('text-align: left')
    expect(table.findAll('th')[1]!.attributes('style')).toContain(
      'text-align: right',
    )
    expect(table.find('tbody strong').text()).toBe('A')
    expect(table.find('tbody del').text()).toBe('old')

    const details = wrapper.find('details.syn-accordion')
    expect(details.exists()).toBe(true)
    expect(details.element.hasAttribute('open')).toBe(false)
    expect(details.text()).toContain('More')
    expect(details.text()).toContain('Body')

    const figure = wrapper.find('figure.syn-figure')
    expect(figure.find('img').attributes('src')).toBe('/assets/example.webp')
    expect(figure.text()).toContain('A & B')
    expect(wrapper.find('.syn-divider').exists()).toBe(true)
  })

  it('renders the same units during SSR', async () => {
    const context = makeContext()
    const app = createSSRApp({
      render: () => h(LocaleContent, { units }),
    })
    app.provide(SYNCTROL_CONTEXT_KEY, context)
    app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)

    const html = await renderToString(app)
    expect(html).toContain('<table>')
    expect(html).toContain('text-align:left')
    expect(html).toContain('text-align:right')
    expect(html).toContain('<del>old</del>')
    expect(html).toContain('class="syn-accordion"')
    expect(html).not.toContain('class="syn-accordion" open')
    expect(html).toContain('<figure class="syn-figure"')
    expect(html).toContain('/assets/example.webp')
    expect(html).toContain('A &amp; B')
    expect(html).toContain('class="syn-divider"')
  })

  it('renders route markers and download links from resolved targets', () => {
    const context = makeContext()
    const wrapper = mount(LocaleContent, {
      props: {
        units: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'link',
                href: '/docs/news/',
                target: {
                  kind: 'route',
                  href: '/docs/news/',
                  routePath: '/news/',
                },
                children: [{ type: 'text', text: 'News' }],
              },
              { type: 'text', text: ' ' },
              {
                type: 'link',
                href: '/docs/assets/file.hash.pdf',
                target: {
                  kind: 'asset',
                  href: '/docs/assets/file.hash.pdf',
                  download: true,
                },
                children: [{ type: 'text', text: 'PDF' }],
              },
            ],
          },
        ],
      },
      ...provideContext(context),
    })
    const links = wrapper.findAll('a')
    expect(links[0]!.attributes('data-syn-route')).toBe('/news/')
    expect(links[0]!.attributes('href')).toBe('/docs/news/')
    expect(links[1]!.attributes('download')).toBe('')
    expect(links[1]!.attributes('data-syn-route')).toBeUndefined()
  })


  it('refuses unsafe URLs on the client as well as during compilation', () => {
    const context = makeContext()
    const wrapper = mount(LocaleContent, {
      props: {
        units: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'link',
                href: 'javascript:alert(1)',
                children: [{ type: 'text', text: 'Bad' }],
              },
            ],
          },
          {
            type: 'component',
            name: 'Button',
            props: { href: 'javascript:alert(1)' },
            children: [
              {
                type: 'paragraph',
                children: [{ type: 'text', text: 'Bad button' }],
              },
            ],
          },
        ],
      },
      ...provideContext(context),
    })
    expect(wrapper.find('a[href^="javascript:"]').exists()).toBe(false)
    expect(wrapper.find('.syn-button').element.tagName).toBe('BUTTON')
  })


  it('renders block roots outside paragraphs and hydrates them without invalid nesting', async () => {
    const context = makeContext()
    const body = compileMarkdownToRenderUnits(
      `Before

<Figure src="/assets/a.webp" caption="A" />

<Divider />

<Button href="/news/">Read **more**</Button>

After Link`,
    )
    const app = createSSRApp({
      render: () => h(LocaleContent, { units: body }),
    })
    app.provide(SYNCTROL_CONTEXT_KEY, context)
    app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)
    const html = await renderToString(app)
    const window = new Window()
    window.document.body.innerHTML = html
    const document = window.document
    expect(document.querySelector('figure')?.closest('p')).toBeNull()
    expect(document.querySelector('.syn-divider')?.closest('p')).toBeNull()
    const button = document.querySelector('.syn-button')
    expect(button?.tagName).toBe('A')
    expect(button?.querySelector('a')).toBeNull()
    expect(button?.textContent).toContain('Read more')
    await window.happyDOM.close()
  })


  it('renders cross-line Button/Notice content and hashed download links during SSR', async () => {
    const compiled = compileMarkdownToRenderUnits(`<Button
  href="./assets/only.pdf">MyDownload</Button>

<Notice
  title="Tip">MyNotice</Notice>`)
    const units = resolveRenderUnitLinks(compiled, {
      base: '/docs/',
      knownRoutes: new Set(),
      resolveContentAsset: (ref) =>
        ref === './assets/only.pdf'
          ? '/docs/assets/content/page/about/only.deadbeef.pdf'
          : undefined,
    })
    const context = makeContext()
    const app = createSSRApp({
      render: () => h(LocaleContent, { units }),
    })
    app.provide(SYNCTROL_CONTEXT_KEY, context)
    app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)
    const html = await renderToString(app)
    expect(html).toContain('MyDownload')
    expect(html).toContain('MyNotice')
    expect(html).toContain(
      'href="/docs/assets/content/page/about/only.deadbeef.pdf"',
    )
    expect(html).toMatch(/<a[^>]*download[^>]*>/)
    expect(html).not.toContain('&lt;Button')
    expect(html).not.toContain('&lt;Notice')
  })


  it('renders INSTRUCTION players and nested Button after unpaired backtick prefixes during SSR', async () => {
    const instruction = readFileSync(resolve('INSTRUCTION.md'), 'utf8')
    const blocks = [...instruction.matchAll(/```md\n([\s\S]*?)```/g)].map(
      (match) => match[1]!,
    )
    const example = blocks.find((block) => block.includes('<TabView>'))!
    const prefixes = [
      '    const tick = "`";',
      'A lone ` backtick in a normal paragraph.',
      '<!-- comment with ` backtick -->',
      '<!-- multiline comment\nwith ` backtick\n-->',
      '<Notice title="Title with ` backtick">Prefix notice</Notice>',
      'Escaped \\` backtick stays literal.',
      '```ts\nconst tick = "`";\n```',
    ]
    for (const prefix of prefixes) {
      const units = compileMarkdownToRenderUnits(`${prefix}\n\n${example}\n\n<Box>\n  <Notice>\n    <Button href="./assets/only.pdf">Download</Button>\n  </Notice>\n</Box>\n\n<TabView>\n  <TabPanel label="MySample">\n    <OnlinePlayer type="audio" link="./assets/take.mp3" />\n  </TabPanel>\n</TabView>`, {
        path: '/SSR-E01.md',
      })
      const context = makeContext()
      const app = createSSRApp({
        render: () => h(LocaleContent, { units }),
      })
      app.provide(SYNCTROL_CONTEXT_KEY, context)
      app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)
      const html = await renderToString(app)
      expect(html).toContain('data-testid="tabview"')
      expect((html.match(/class="syn-online-player"/g) ?? []).length).toBe(3)
      expect(html).toContain('class="syn-button"')
      expect(html).toContain('Download')
      expect(html).not.toContain('&lt;TabView')
      expect(html).not.toContain('&lt;TabPanel')
      expect(html).not.toContain('&lt;OnlinePlayer')
      expect(html).not.toContain('&lt;Button')
    }
  })


  it('renders multiline inline code examples as code instead of OnlinePlayer during SSR', async () => {
    const variants = [
      'if a<b, see `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'Example:\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n2. next\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n*\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n1.\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '<b and `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> if a<b, see `start\n> middle\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '--\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '===\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- item `start\n===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> quote `start\n===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> > quote `start\n> x\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - item `start\n  ===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- > quote `start\n  --\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - > quote `start\n>   --\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\nend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- > text `start\n> quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - > text `start\n> > quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n\tend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n\tend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - 1.     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - >     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - -     item `start\n      end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
    ]
    for (const variant of variants) {
      const units = compileMarkdownToRenderUnits(variant)
      expect(JSON.stringify(units)).not.toContain('"name":"OnlinePlayer"')
      const context = makeContext()
      const app = createSSRApp({
        render: () => h(LocaleContent, { units }),
      })
      app.provide(SYNCTROL_CONTEXT_KEY, context)
      app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)
      const html = await renderToString(app)
      expect(html).toContain('<code>')
      expect(html).toContain('&lt;OnlinePlayer')
      expect(html).not.toContain('syn-online-player')
    }
  })

  it('renders Member and Social components with resolved assets during SSR', async () => {
    const compiled = compileMarkdownToRenderUnits(`<Member name="Alice Chen" avatar="./assets/alice.webp">
**编曲 / 制作。** 负责旋律与编曲。

<Social icon="./assets/github.svg" href="https://github.com/alice" label="GitHub" />
</Member>

<Social icon="/assets/icons/x.svg" href="https://x.com/synctrol" label="X" />`)
    const units = resolveRenderUnitLinks(compiled, {
      base: '/docs/',
      knownRoutes: new Set(),
      resolveContentAsset: (ref) => {
        const assets: Record<string, string> = {
          './assets/alice.webp':
            '/docs/assets/content/page/about/alice.deadbeef.webp',
          './assets/github.svg':
            '/docs/assets/content/page/about/github.deadbeef.svg',
        }
        return assets[ref]
      },
    })
    const context = makeContext()
    const app = createSSRApp({
      render: () => h(LocaleContent, { units }),
    })
    app.provide(SYNCTROL_CONTEXT_KEY, context)
    app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)
    const html = await renderToString(app)
    expect(html).toContain('class="syn-member"')
    expect(html).toContain(
      'src="/docs/assets/content/page/about/alice.deadbeef.webp"',
    )
    expect(html).toContain('alt="Alice Chen"')
    expect(html).toContain('class="syn-member__bio"')
    expect(html).toContain('<strong>编曲 / 制作。</strong>')
    expect(html).toContain('class="syn-member__socials"')
    expect(html).toContain(
      'href="https://github.com/alice" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub"',
    )
    expect(html).toContain(
      'url(&quot;/docs/assets/content/page/about/github.deadbeef.svg&quot;)',
    )
    expect(html).toContain('url(&quot;/docs/assets/icons/x.svg&quot;)')
    expect(html).toContain('class="syn-social"')
    expect(html).not.toContain('&lt;Member')
    expect(html).not.toContain('&lt;Social')
  })

  it('renders the INSTRUCTION TabView example as players during SSR', async () => {
    const instruction = readFileSync(resolve('INSTRUCTION.md'), 'utf8')
    const blocks = [...instruction.matchAll(/```md\n([\s\S]*?)```/g)].map(
      (match) => match[1]!,
    )
    const example = blocks.find((block) => block.includes('<TabView>'))!
    const units = compileMarkdownToRenderUnits(example, {
      path: '/INSTRUCTION-example.md',
    })
    const context = makeContext()
    const app = createSSRApp({
      render: () => h(LocaleContent, { units }),
    })
    app.provide(SYNCTROL_CONTEXT_KEY, context)
    app.provide(SYNCTROL_THEME_OPTIONS_KEY, context.theme)
    const html = await renderToString(app)
    expect(html).toContain('data-testid="tabview"')
    expect((html.match(/syn-online-player/g) ?? []).length).toBeGreaterThan(0)
    expect(html).not.toContain('&lt;OnlinePlayer')
    expect(html).not.toContain('&lt;TabView')
    expect(html).toContain('iframe')
    expect(html).toContain('music.163.com')
  })

})
