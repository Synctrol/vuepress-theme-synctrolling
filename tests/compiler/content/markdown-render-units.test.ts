import { describe, expect, it } from 'vitest'
import {
  compileMarkdownToRenderUnits,
  rewriteRenderUnitAssets,
} from '../../../src/compiler/content/markdown-to-render-units'
import {
  isDiagnosticError,
  SynctrolDiagnosticError,
} from '../../../src/compiler/diagnostics'

function expectDiagnostic(markdown: string, code: string, message: RegExp): void {
  try {
    compileMarkdownToRenderUnits(markdown, { path: '/content/demo.md' })
    expect.unreachable('should have thrown')
  } catch (error) {
    expect(error).toBeInstanceOf(SynctrolDiagnosticError)
    expect(isDiagnosticError(error)).toBe(true)
    if (isDiagnosticError(error)) {
      expect(error.diagnostics[0]!.code).toBe(code)
      expect(error.diagnostics[0]!.message).toMatch(message)
      expect(error.diagnostics[0]!.path).toBe('/content/demo.md')
    }
  }
}

describe('compileMarkdownToRenderUnits', () => {
  it('compiles standard markdown blocks and inline formatting', () => {
    const units = compileMarkdownToRenderUnits(
      `# Title

Paragraph with *emphasis*, **strong**, \`code\`, [link](/about/ "About"), and ![alt](./assets/a.webp "A").

- one
- two

1. first
2. second

> Quote

\`\`\`ts
const x = 1
\`\`\`

---
`,
    )

    expect(units).toEqual([
      {
        type: 'heading',
        level: 1,
        children: [{ type: 'text', text: 'Title' }],
      },
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Paragraph with ' },
          { type: 'emphasis', children: [{ type: 'text', text: 'emphasis' }] },
          { type: 'text', text: ', ' },
          { type: 'strong', children: [{ type: 'text', text: 'strong' }] },
          { type: 'text', text: ', ' },
          { type: 'code', text: 'code' },
          { type: 'text', text: ', ' },
          {
            type: 'link',
            href: '/about/',
            title: 'About',
            children: [{ type: 'text', text: 'link' }],
          },
          { type: 'text', text: ', and ' },
          {
            type: 'image',
            src: './assets/a.webp',
            alt: 'alt',
            title: 'A',
          },
          { type: 'text', text: '.' },
        ],
      },
      {
        type: 'list',
        ordered: false,
        items: [
          [{ type: 'paragraph', children: [{ type: 'text', text: 'one' }] }],
          [{ type: 'paragraph', children: [{ type: 'text', text: 'two' }] }],
        ],
      },
      {
        type: 'list',
        ordered: true,
        items: [
          [{ type: 'paragraph', children: [{ type: 'text', text: 'first' }] }],
          [{ type: 'paragraph', children: [{ type: 'text', text: 'second' }] }],
        ],
      },
      {
        type: 'blockquote',
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Quote' }] },
        ],
      },
      { type: 'code', language: 'ts', content: 'const x = 1' },
      { type: 'hr' },
    ])
  })

  it('compiles block components with nested tags and children', () => {
    const units = compileMarkdownToRenderUnits(`
<TabView>
<TabPanel label="Disc 1">

Some **markdown**

</TabPanel>
<TabPanel label="Disc 2">
Second panel
</TabPanel>
</TabView>

<OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
`)
    expect(units[0]).toEqual({
      type: 'component',
      name: 'TabView',
      props: {},
      children: [
        {
          type: 'component',
          name: 'TabPanel',
          props: { label: 'Disc 1' },
          children: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Some ' },
                { type: 'strong', children: [{ type: 'text', text: 'markdown' }] },
              ],
            },
          ],
        },
        {
          type: 'component',
          name: 'TabPanel',
          props: { label: 'Disc 2' },
          children: [
            {
              type: 'paragraph',
              children: [{ type: 'text', text: 'Second panel' }],
            },
          ],
        },
      ],
    })
    expect(units[1]).toEqual({
      type: 'component',
      name: 'OnlinePlayer',
      props: {
        type: 'youtube',
        link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
      children: [],
    })
  })

  it('compiles inline components inside paragraphs', () => {
    const units = compileMarkdownToRenderUnits(
      `Go <Button href="/releases/">browse</Button> now.`,
    )
    expect(units).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Go ' },
          {
            type: 'component',
            name: 'Button',
            props: { href: '/releases/' },
            inlineChildren: [{ type: 'text', text: 'browse' }],
          },
          { type: 'text', text: ' now.' },
        ],
      },
    ])
  })

  it('rejects retired components, formatters and raw HTML', () => {
    expectDiagnostic('<AlbumArtwork />', 'UNKNOWN_COMPONENT', /AlbumArtwork/)
    expectDiagnostic(
      '<NewAlbumReleased title="x" />',
      'UNKNOWN_COMPONENT',
      /NewAlbumReleased/,
    )
    expectDiagnostic(
      '::: home-logo\n# SYNCTROL\n:::',
      'UNSUPPORTED_FORMATTER',
      /home-logo/,
    )
    expectDiagnostic('<div>raw</div>', 'RAW_HTML_NOT_ALLOWED', /div/)
  })

  it('rewrites asset props and recursive children', () => {
    const units = compileMarkdownToRenderUnits(
      `![x](./assets/a.webp)\n\n<Figure src="./assets/b.webp" />`,
    )
    const rewritten = rewriteRenderUnitAssets(units, (ref) =>
      ref === './assets/a.webp'
        ? '/assets/a.hash.webp'
        : ref === './assets/b.webp'
          ? '/assets/b.hash.webp'
          : undefined,
    )
    expect(rewritten).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'image', src: '/assets/a.hash.webp', alt: 'x' },
        ],
      },
      {
        type: 'component',
        name: 'Figure',
        props: { src: '/assets/b.hash.webp' },
        children: [],
      },
    ])
  })
})
