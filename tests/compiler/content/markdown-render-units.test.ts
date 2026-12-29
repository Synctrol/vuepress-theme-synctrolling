import { describe, expect, it } from 'vitest'
import {
  compileMarkdownToRenderUnits,
  compileMarkdownToRenderUnitsCached,
  rewriteRenderUnitAssets,
  tokenizeMarkdownCached,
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

  it('compiles Member cards with nested and inline Social links', () => {
    const units = compileMarkdownToRenderUnits(`<Member name="Alice Chen" avatar="./assets/alice.webp">
编曲 / 制作。负责旋律与编曲。

<Social icon="./assets/github.svg" href="https://github.com/alice" label="GitHub" />
</Member>

Follow <Social icon="/assets/icons/x.svg" href="https://x.com/synctrol" label="X" />`)
    expect(units).toEqual([
      {
        type: 'component',
        name: 'Member',
        props: {
          name: 'Alice Chen',
          avatar: './assets/alice.webp',
        },
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: '编曲 / 制作。负责旋律与编曲。' },
            ],
          },
          {
            type: 'component',
            name: 'Social',
            props: {
              icon: './assets/github.svg',
              href: 'https://github.com/alice',
              label: 'GitHub',
            },
            children: [],
          },
        ],
      },
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Follow ' },
          {
            type: 'component',
            name: 'Social',
            props: {
              icon: '/assets/icons/x.svg',
              href: 'https://x.com/synctrol',
              label: 'X',
            },
            inlineChildren: [],
          },
        ],
      },
    ])
  })

  it('validates Member and Social required props and placement', () => {
    expectDiagnostic(
      '<Member avatar="./assets/a.webp">Body</Member>',
      'MISSING_COMPONENT_PROP',
      /name/,
    )
    expectDiagnostic(
      '<Member name="Alice">Body</Member>',
      'MISSING_COMPONENT_PROP',
      /avatar/,
    )
    expectDiagnostic(
      '<Social href="https://example.com" label="Example" />',
      'MISSING_COMPONENT_PROP',
      /icon/,
    )
    expectDiagnostic(
      '<Social icon="/assets/x.svg" href="javascript:alert(1)" label="Bad" />',
      'UNSAFE_LINK_URL',
      /href/,
    )
    expectDiagnostic(
      'a <Member name="Alice" avatar="./assets/a.webp">Body</Member> b',
      'INVALID_COMPONENT_PLACEMENT',
      /must be used as a block component/,
    )
  })

  it('compiles navigation footer components', () => {
    expect(
      compileMarkdownToRenderUnits(
        `<SocialLinks />

<Divider />

<LanguageSwitcher />`,
      ),
    ).toEqual([
      { type: 'component', name: 'SocialLinks', props: {}, children: [] },
      { type: 'component', name: 'Divider', props: {}, children: [] },
      { type: 'component', name: 'LanguageSwitcher', props: {}, children: [] },
    ])
    expect(
      compileMarkdownToRenderUnits('Switch <LanguageSwitcher /> now.').length,
    ).toBe(1)
    expectDiagnostic(
      'Inline <SocialLinks /> is not allowed.',
      'INVALID_COMPONENT_PLACEMENT',
      /must be used as a block component/,
    )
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

  it('treats self-closing tags with or without a space identically', () => {
    expect(compileMarkdownToRenderUnits('<Divider/>')).toEqual(
      compileMarkdownToRenderUnits('<Divider />'),
    )
    expect(compileMarkdownToRenderUnits('<Divider/>')).toEqual([
      { type: 'component', name: 'Divider', props: {}, children: [] },
    ])
    expect(
      compileMarkdownToRenderUnits("<Figure src='./assets/q.png' />"),
    ).toEqual([
      {
        type: 'component',
        name: 'Figure',
        props: { src: './assets/q.png' },
        children: [],
      },
    ])
  })

  it('compiles GFM tables and strikethrough inline markup', () => {
    const units = compileMarkdownToRenderUnits(
      `| Name | Value |
| :--- | ---: |
| **A** | ~~old~~ |

Text with ~~removed~~ markup.`,
    )
    expect(units).toEqual([
      {
        type: 'table',
        align: ['left', 'right'],
        head: [
          [{ type: 'text', text: 'Name' }],
          [{ type: 'text', text: 'Value' }],
        ],
        rows: [
          [
            [{ type: 'strong', children: [{ type: 'text', text: 'A' }] }],
            [
              {
                type: 'strikethrough',
                children: [{ type: 'text', text: 'old' }],
              },
            ],
          ],
        ],
      },
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Text with ' },
          {
            type: 'strikethrough',
            children: [{ type: 'text', text: 'removed' }],
          },
          { type: 'text', text: ' markup.' },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits('| a | b |\n| --- | --- |\n| 1 | 2 |'),
    ).toEqual([
      {
        type: 'table',
        align: [null, null],
        head: [[{ type: 'text', text: 'a' }], [{ type: 'text', text: 'b' }]],
        rows: [
          [
            [{ type: 'text', text: '1' }],
            [{ type: 'text', text: '2' }],
          ],
        ],
      },
    ])
  })

  it('normalizes boolean props and Vue-style dynamic bindings', () => {
    expect(
      compileMarkdownToRenderUnits(
        `<AlbumTracklist :showArtist="false" :showDesc="true" />

<Accordion label="More" open="false">Body</Accordion>

<Accordion label="Shorthand" open>Body</Accordion>

<Notice type="warning" title="Note">Body</Notice>`,
      ),
    ).toEqual([
      {
        type: 'component',
        name: 'AlbumTracklist',
        props: { showArtist: false, showDesc: true },
        children: [],
      },
      {
        type: 'component',
        name: 'Accordion',
        props: { label: 'More', open: false },
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Body' }] },
        ],
      },
      {
        type: 'component',
        name: 'Accordion',
        props: { label: 'Shorthand', open: true },
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Body' }] },
        ],
      },
      {
        type: 'component',
        name: 'Notice',
        props: { type: 'warning', title: 'Note' },
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Body' }] },
        ],
      },
    ])
  })

  it('rejects missing required, unknown and invalid component props', () => {
    expectDiagnostic('<Figure />', 'MISSING_COMPONENT_PROP', /src/)
    expectDiagnostic(
      '<Figure src="./assets/a.webp" unknown="x" />',
      'UNKNOWN_COMPONENT_PROP',
      /unknown/,
    )
    expectDiagnostic(
      '<Accordion label="More" open="maybe">Body</Accordion>',
      'INVALID_COMPONENT_PROP',
      /boolean/,
    )
    expectDiagnostic(
      '<Notice type="danger">Body</Notice>',
      'INVALID_COMPONENT_PROP',
      /expected one of/,
    )
    expectDiagnostic(
      '<TabPanel :label="\'x\'">Body</TabPanel>',
      'INVALID_COMPONENT_PROP',
      /only supported for boolean/,
    )
  })


  it('parses naturally indented component containers and preserves extra code indentation', () => {
    const units = compileMarkdownToRenderUnits(`<TabView>
  <TabPanel label="Listen">
    <OnlinePlayer type="netease" link="https://music.163.com/#/album?id=368479005" />
  </TabPanel>
  <TabPanel label="Video">
    <OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
  </TabPanel>
</TabView>`)
    expect(units).toHaveLength(1)
    if (units[0]?.type !== 'component' || units[0].name !== 'TabView') {
      throw new Error('expected TabView component')
    }
    expect(units[0].children).toHaveLength(2)
    expect(
      units[0].children.map((child) =>
        child.type === 'component' ? child.name : child.type,
      ),
    ).toEqual(['TabPanel', 'TabPanel'])
    const players = units[0].children.flatMap((panel) =>
      panel.type === 'component'
        ? panel.children.filter(
            (child) => child.type === 'component' && child.name === 'OnlinePlayer',
          )
        : [],
    )
    expect(players).toHaveLength(2)

    const mixed = compileMarkdownToRenderUnits(`<Box>
  text

    <Figure src="./assets/code.png" />

  \`\`\`md
  <Figure src="./assets/fence.png" />
  \`\`\`
</Box>`)
    expect(mixed).toHaveLength(1)
    const box = mixed[0]!
    if (box.type !== 'component' || box.name !== 'Box') {
      throw new Error('expected Box component')
    }
    expect(box.children[0]).toEqual({
      type: 'paragraph',
      children: [{ type: 'text', text: 'text' }],
    })
    expect(box.children[1]).toEqual({
      type: 'code',
      content: '<Figure src="./assets/code.png" />',
    })
    expect(box.children[2]).toEqual({
      type: 'code',
      language: 'md',
      content: '<Figure src="./assets/fence.png" />',
    })
  })

  it('supports multiline component tags, multiline comments and autolinks', () => {
    expect(
      compileMarkdownToRenderUnits(`<Figure
  src="./assets/a.webp"
  caption="A"
/>

<Button
  href="/releases/">
Go
</Button>

<!-- multiline
<Box>
comment -->`),
    ).toEqual([
      {
        type: 'component',
        name: 'Figure',
        props: { src: './assets/a.webp', caption: 'A' },
        children: [],
      },
      {
        type: 'component',
        name: 'Button',
        props: { href: '/releases/' },
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Go' }] },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits('<user+tag@example.com>\n\n<https://example.com>'),
    ).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'mailto:user+tag@example.com',
            children: [{ type: 'text', text: 'user+tag@example.com' }],
          },
        ],
      },
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'https://example.com',
            children: [{ type: 'text', text: 'https://example.com' }],
          },
        ],
      },
    ])
  })

  it('rejects inline block roots and interactive content inside buttons', () => {
    expectDiagnostic(
      'a <Figure src="./assets/a.png" /> b',
      'INVALID_COMPONENT_PLACEMENT',
      /must be used as a block component/,
    )
    expectDiagnostic(
      'a <Divider/> b',
      'INVALID_COMPONENT_PLACEMENT',
      /must be used as a block component/,
    )
    expectDiagnostic(
      '<Button href="/news/">[Nested](/news/)</Button>',
      'INVALID_COMPONENT_PLACEMENT',
      /cannot contain links/,
    )
    expectDiagnostic(
      '<Button href="/news/"><Button href="/about/">Nested</Button></Button>',
      'INVALID_COMPONENT_PLACEMENT',
      /only allows non-interactive inline content|does not allow child component <Button>|cannot contain links/,
    )
    expectDiagnostic(
      '<Button href="/news/">\n# Heading\n</Button>',
      'INVALID_COMPONENT_PLACEMENT',
      /only allows non-interactive inline content/,
    )
    expect(
      compileMarkdownToRenderUnits(
        'Go <Button href="/releases/">**browse**</Button> now.',
      ),
    ).toHaveLength(1)
  })

  it('guards very deep component nesting without overflowing the stack', () => {
    const deep = '<Box>\n'.repeat(3500) + '</Box>\n'.repeat(3500)
    expectDiagnostic(deep, 'MARKDOWN_RECURSION_LIMIT', /maximum depth/)
  })


  it('preserves root and container indented code and fenced code verbatim', () => {
    const rootCode =
      '    <Figure src="./assets/no.png"/>\n\n  <Divider/>'
    expect(compileMarkdownToRenderUnits(rootCode)).toEqual([
      {
        type: 'code',
        content: '<Figure src="./assets/no.png"/>',
      },
      {
        type: 'component',
        name: 'Divider',
        props: {},
        children: [],
      },
    ])

    const boxed = compileMarkdownToRenderUnits(`<Box>
  text

    <Figure src="./assets/code.png" />

  <Divider/>
</Box>`)
    expect(boxed).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'text' }],
          },
          {
            type: 'code',
            content: '<Figure src="./assets/code.png" />',
          },
          {
            type: 'component',
            name: 'Divider',
            props: {},
            children: [],
          },
        ],
      },
    ])

    expect(
      compileMarkdownToRenderUnits('```ts\n  x\n  y\n```'),
    ).toEqual([
      {
        type: 'code',
        language: 'ts',
        content: '  x\n  y',
      },
    ])
    expect(
      compileMarkdownToRenderUnits('```\n\tx\n\tz\n```'),
    ).toEqual([
      {
        type: 'code',
        content: '\tx\n\tz',
      },
    ])
  })


  it('keeps uppercase email autolinks and inline code in Button content', () => {
    expect(
      compileMarkdownToRenderUnits('<User+tag@example.com>'),
    ).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'mailto:User+tag@example.com',
            children: [{ type: 'text', text: 'User+tag@example.com' }],
          },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '<Button href="/x">`<bad`</Button>',
      ),
    ).toEqual([
      {
        type: 'component',
        name: 'Button',
        props: { href: '/x' },
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'code', text: '<bad' }],
          },
        ],
      },
    ])
  })


  it('skips inline and fenced code while preprocessing component-like tags', () => {
    expect(
      compileMarkdownToRenderUnits('<Button href="/x">`<Box`</Button>'),
    ).toEqual([
      {
        type: 'component',
        name: 'Button',
        props: { href: '/x' },
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'code', text: '<Box' }],
          },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '<Button href="/x">`<!DOCTYPE html>`</Button>',
      ),
    ).toEqual([
      {
        type: 'component',
        name: 'Button',
        props: { href: '/x' },
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'code', text: '<!DOCTYPE html>' }],
          },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits('`code\n<Box>\ncode`'),
    ).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'code', text: 'code <Box> code' }],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '```md\n<Box>\n<!DOCTYPE html>\n```',
      ),
    ).toEqual([
      {
        type: 'code',
        language: 'md',
        content: '<Box>\n<!DOCTYPE html>',
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '<Notice title="Tip">`<Box` and `<!DOCTYPE>`</Notice>',
      ),
    ).toEqual([
      {
        type: 'component',
        name: 'Notice',
        props: { title: 'Tip' },
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'code', text: '<Box' },
              { type: 'text', text: ' and ' },
              { type: 'code', text: '<!DOCTYPE>' },
            ],
          },
        ],
      },
    ])
  })


  it('does not let unpaired backticks in earlier blocks hide later components', () => {
    expect(
      compileMarkdownToRenderUnits('    const tick = "`";\n\n<Box>\n  <Notice>\n    <Button href="./assets/only.pdf">Download</Button>\n  </Notice>\n</Box>\n\n<TabView>\n  <TabPanel label="MySample">\n    <OnlinePlayer type="audio" link="./assets/take.mp3" />\n  </TabPanel>\n</TabView>'),
    ).toEqual([
      { type: 'code', content: 'const tick = "`";' },
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'component',
            name: 'Notice',
            props: {},
            children: [
              {
                type: 'component',
                name: 'Button',
                props: { href: './assets/only.pdf' },
                children: [
                  {
                    type: 'paragraph',
                    children: [{ type: 'text', text: 'Download' }],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        type: 'component',
        name: 'TabView',
        props: {},
        children: [
          {
            type: 'component',
            name: 'TabPanel',
            props: { label: 'MySample' },
            children: [
              {
                type: 'component',
                name: 'OnlinePlayer',
                props: { type: 'audio', link: './assets/take.mp3' },
                children: [],
              },
            ],
          },
        ],
      },
    ])
  })


  it('keeps component-like tags inside valid multiline inline code', () => {
    const inlineCode =
      'start <OnlinePlayer type="audio" link="./assets/example.mp3" /> end'
    expect(
      compileMarkdownToRenderUnits(
        'if a<b, see `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'if a<b, see ' },
          { type: 'code', text: inlineCode },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        'Example:\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Example:' },
          { type: 'text', text: ' ' },
          { type: 'code', text: inlineCode },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '`start\n2. next\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'code',
            text: 'start 2. next <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
          },
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '`start\n-*-\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'code',
            text: 'start -*- <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
          },
        ],
      },
    ])
  })

  it('keeps real fenced code, indented code, list interrupts and headings separate', () => {
    expect(
      compileMarkdownToRenderUnits(
        '```md\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\n```',
      ),
    ).toEqual([
      {
        type: 'code',
        language: 'md',
        content:
          '<OnlinePlayer type="audio" link="./assets/example.mp3" />',
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '    `start\n    <OnlinePlayer type="audio" link="./assets/example.mp3" />\n    end`',
      ),
    ).toEqual([
      {
        type: 'code',
        content:
          '`start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '`start\n1. item\n\n<OnlinePlayer type="audio" link="./assets/example.mp3" />',
      ),
    ).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: '`start' }],
      },
      {
        type: 'list',
        ordered: true,
        items: [
          [
            {
              type: 'paragraph',
              children: [{ type: 'text', text: 'item' }],
            },
          ],
        ],
      },
      {
        type: 'component',
        name: 'OnlinePlayer',
        props: { type: 'audio', link: './assets/example.mp3' },
        children: [],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        '# One `\n<Box>\n  <Notice title="Tip">Text</Notice>\n  <Button href="/x">`go`</Button>\n</Box>',
      ),
    ).toEqual([
      {
        type: 'heading',
        level: 1,
        children: [{ type: 'text', text: 'One `' }],
      },
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'component',
            name: 'Notice',
            props: { title: 'Tip' },
            children: [
              {
                type: 'paragraph',
                children: [{ type: 'text', text: 'Text' }],
              },
            ],
          },
          {
            type: 'component',
            name: 'Button',
            props: { href: '/x' },
            children: [
              {
                type: 'paragraph',
                children: [{ type: 'code', text: 'go' }],
              },
            ],
          },
        ],
      },
    ])
  })


  it('keeps multiline inline code across empty list markers, setext headings and blockquotes', () => {
    const inlinePlayer =
      '<OnlinePlayer type="audio" link="./assets/example.mp3" />'
    const nonInterrupting = [
      '*',
      '* ',
      '+',
      '+ ',
      '1.',
      '1. ',
      '1)',
      '1) ',
      '  *',
      '  1.',
    ]
    for (const marker of nonInterrupting) {
      const units = compileMarkdownToRenderUnits(
        `if a<b, see \`start\n${marker}\n${inlinePlayer}\nend\``,
      )
      expect(JSON.stringify(units)).not.toContain('"name":"OnlinePlayer"')
      expect(JSON.stringify(units)).toContain('start')
      expect(JSON.stringify(units)).toContain('end')
    }

    const interrupting = [
      '* item',
      '- item',
      '+ item',
      '1. item',
      '1) item',
      '01. item',
      '000000001. item',
      '  1. item',
      '=',
      '==',
      '===',
      '-',
      '--',
      '---',
      '  ===',
    ]
    for (const marker of interrupting) {
      const units = compileMarkdownToRenderUnits(
        `if a<b, see \`start\n${marker}\n${inlinePlayer}\nend\``,
      )
      expect(JSON.stringify(units)).toContain('"name":"OnlinePlayer"')
    }

    for (const prefix of ['<b and `start', '</b `start', '<x-y `start']) {
      const units = compileMarkdownToRenderUnits(
        `${prefix}\n${inlinePlayer}\nend\``,
      )
      expect(JSON.stringify(units)).not.toContain('"name":"OnlinePlayer"')
      expect(JSON.stringify(units)).toContain(
        'start <OnlinePlayer type=\\"audio\\" link=\\"./assets/example.mp3\\" /> end',
      )
    }

    const blockquote = compileMarkdownToRenderUnits(
      '> if a<b, see `start\n> middle\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
    )
    expect(blockquote).toEqual([
      {
        type: 'blockquote',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'if a<b, see ' },
              {
                type: 'code',
                text: 'start middle <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
              },
            ],
          },
        ],
      },
    ])
    const quoted = compileMarkdownToRenderUnits(
      '> `start\n> <OnlinePlayer type="audio" link="./assets/example.mp3" />\n> end`',
    )
    expect(quoted).toEqual([
      {
        type: 'blockquote',
        children: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'code',
                text: 'start <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
              },
            ],
          },
        ],
      },
    ])
  })


  it('keeps standalone and lazy setext-like lines inside inline code', () => {
    const inlinePlayer =
      '<OnlinePlayer type="audio" link="./assets/example.mp3" />'
    const expectInlineCode = (units: ReturnType<typeof compileMarkdownToRenderUnits>): void => {
      const json = JSON.stringify(units)
      expect(json).not.toContain('"name":"OnlinePlayer"')
      expect(json).toContain('"type":"code"')
      expect(json).toContain('<OnlinePlayer')
      expect(json).toContain('start')
      expect(json).toContain('end')
    }

    for (const marker of ['--', '=', '==', '===']) {
      expectInlineCode(
        compileMarkdownToRenderUnits(
          `${marker}\n    \`start\n${inlinePlayer}\nend\``,
        ),
      )
    }

    for (const marker of ['--', '=', '==', '===', '====', ' ===']) {
      expectInlineCode(
        compileMarkdownToRenderUnits(
          `- item \`start\n${marker}\n${inlinePlayer}\nend\``,
        ),
      )
    }
    expectInlineCode(
      compileMarkdownToRenderUnits(
        `1. item \`start\n  ===\n${inlinePlayer}\nend\``,
      ),
    )

    for (const marker of ['--', '=', '==', '===', '====', ' ===', '  ===', '   ===']) {
      expectInlineCode(
        compileMarkdownToRenderUnits(
          `> quote \`start\n${marker}\n${inlinePlayer}\nend\``,
        ),
      )
    }

    for (const body of [
      `> > quote \`start\n> x\n${inlinePlayer}\nend\``,
      `> > quote \`start\nx\n${inlinePlayer}\nend\``,
    ]) {
      expectInlineCode(compileMarkdownToRenderUnits(body))
    }

    const alignedList = compileMarkdownToRenderUnits(
      `- item \`start\n  ===\n${inlinePlayer}\nend\``,
    )
    expect(JSON.stringify(alignedList)).toContain('"type":"heading"')
    expect(JSON.stringify(alignedList)).toContain('"name":"OnlinePlayer"')
    const alignedQuote = compileMarkdownToRenderUnits(
      `> quote \`start\n> ===\n${inlinePlayer}\nend\``,
    )
    expect(JSON.stringify(alignedQuote)).toContain('"type":"heading"')
    expect(JSON.stringify(alignedQuote)).toContain('"name":"OnlinePlayer"')
    const nestedBoundary = compileMarkdownToRenderUnits(
      `> > quote \`start\n> > > ${inlinePlayer}\nend\``,
    )
    expect(JSON.stringify(nestedBoundary)).toContain('"name":"OnlinePlayer"')
  })


  it('tracks nested container stacks for multiline inline code', () => {
    const inlinePlayer =
      '<OnlinePlayer type="audio" link="./assets/example.mp3" />'
    const expectInlineCode = (units: ReturnType<typeof compileMarkdownToRenderUnits>): void => {
      const json = JSON.stringify(units)
      expect(json).not.toContain('"name":"OnlinePlayer"')
      expect(json).toContain('"type":"code"')
      expect(json).toContain('<OnlinePlayer')
      expect(json).toContain('start')
      expect(json).toContain('end')
    }
    const nestedListCases = [
      `- - item \`start\n  ===\n${inlinePlayer}\nend\``,
      `- - item \`start\n  --\n${inlinePlayer}\nend\``,
      `- - item \`start\n   ===\n${inlinePlayer}\nend\``,
      `- 1. item \`start\n  ===\n${inlinePlayer}\nend\``,
      `- 1. item \`start\n    ===\n${inlinePlayer}\nend\``,
      `- 1. item \`start\n\t--\n${inlinePlayer}\nend\``,
      `1. - item \`start\n   ===\n${inlinePlayer}\nend\``,
      `1. - item \`start\n    ===\n${inlinePlayer}\nend\``,
    ]
    for (const body of nestedListCases) {
      expectInlineCode(compileMarkdownToRenderUnits(body))
    }

    for (const body of [
      `- > quote \`start\n  --\n${inlinePlayer}\nend\``,
      `- > quote \`start\n  > x\n${inlinePlayer}\nend\``,
      `> - > quote \`start\n>   --\n${inlinePlayer}\nend\``,
    ]) {
      expectInlineCode(compileMarkdownToRenderUnits(body))
    }

    const alignedNested = compileMarkdownToRenderUnits(
      `- - item \`start\n    ===\n${inlinePlayer}\nend\``,
    )
    expect(JSON.stringify(alignedNested)).toContain('"type":"heading"')
    expect(JSON.stringify(alignedNested)).toContain('"name":"OnlinePlayer"')
    const alignedListQuote = compileMarkdownToRenderUnits(
      `- > quote \`start\n  > ===\n${inlinePlayer}\nend\``,
    )
    expect(JSON.stringify(alignedListQuote)).toContain('"type":"heading"')
    expect(JSON.stringify(alignedListQuote)).toContain('"name":"OnlinePlayer"')
  })

  it('does not leak inline code state out of indented code blocks in list items', () => {
    const inlinePlayer =
      '<OnlinePlayer type="audio" link="./assets/example.mp3" />'
    for (const secondLine of ['end`', '<b and `']) {
      const units = compileMarkdownToRenderUnits(
        `-     item \`start\n${secondLine}\n${inlinePlayer}\nend\``,
      )
      const json = JSON.stringify(units)
      expect(json).not.toContain('"name":"OnlinePlayer"')
      expect(json).toContain('"type":"code"')
      expect(json).toContain('item `start')
      expect(json).toContain('<OnlinePlayer')
    }
  })


  it('stops resolving inner containers when an outer list layer is not matched', () => {
    const q1 = compileMarkdownToRenderUnits(
      '- > text `start\n> quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
    )
    expect(q1).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          [
            {
              type: 'blockquote',
              children: [
                {
                  type: 'paragraph',
                  children: [{ type: 'text', text: 'text `start' }],
                },
              ],
            },
          ],
        ],
      },
      {
        type: 'blockquote',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'quote ' },
              {
                type: 'code',
                text: 'end <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
              },
            ],
          },
        ],
      },
    ])
    const q2 = compileMarkdownToRenderUnits(
      '> - > text `start\n> > quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
    )
    expect(q2).toEqual([
      {
        type: 'blockquote',
        children: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                {
                  type: 'blockquote',
                  children: [
                    {
                      type: 'paragraph',
                      children: [{ type: 'text', text: 'text `start' }],
                    },
                  ],
                },
              ],
            ],
          },
          {
            type: 'blockquote',
            children: [
              {
                type: 'paragraph',
                children: [
                  { type: 'text', text: 'quote ' },
                  {
                    type: 'code',
                    text: 'end <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
                  },
                ],
              },
            ],
          },
        ],
      },
    ])
    const transition = compileMarkdownToRenderUnits(
      '- > text `start\n> quote `end\n<Box>\n  <Notice title="Tip">Real</Notice>\n</Box>',
    )
    expect(JSON.stringify(transition)).not.toContain('OnlinePlayer')
  })

  it('keeps list containers after indented code blocks and supports tab and nested variants', () => {
    const inlinePlayer =
      '<OnlinePlayer type="audio" link="./assets/example.mp3" />'
    const item1 = compileMarkdownToRenderUnits(
      `-     item \`start\n    end\`\n${inlinePlayer}\nend\``,
    )
    expect(item1).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          [
            { type: 'code', content: 'item `start' },
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'end' },
                {
                  type: 'code',
                  text: ' <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
                },
              ],
            },
          ],
        ],
      },
    ])
    const item2 = compileMarkdownToRenderUnits(
      `-     item \`start\n    \`z\n${inlinePlayer}\nend\``,
    )
    expect(item2).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          [
            { type: 'code', content: 'item `start' },
            {
              type: 'paragraph',
              children: [
                {
                  type: 'code',
                  text: 'z <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
                },
              ],
            },
          ],
        ],
      },
    ])
    for (const body of [
      `-     item \`start\n\tend\`\n${inlinePlayer}\nend\``,
      `- -     item \`start\n      end\`\n${inlinePlayer}\nend\``,
      `1. -     item \`start\n        end\`\n${inlinePlayer}\nend\``,
    ]) {
      const units = compileMarkdownToRenderUnits(body)
      const json = JSON.stringify(units)
      expect(json).not.toContain('"name":"OnlinePlayer"')
      expect(json).toContain('"type":"code"')
      expect(json).toContain('<OnlinePlayer')
    }
  })


  it('keeps matched outer containers when nested code blocks return to outer paragraphs', () => {
    const inlinePlayer =
      '<OnlinePlayer type="audio" link="./assets/example.mp3" />'
    const outerParagraph = {
      type: 'paragraph' as const,
      children: [
        { type: 'text' as const, text: 'end' },
        {
          type: 'code' as const,
          text: ' <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
        },
      ],
    }
    expect(
      compileMarkdownToRenderUnits(
        `- 1.     item \`start\n    end\`\n${inlinePlayer}\nend\``,
      ),
    ).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          [
            {
              type: 'list',
              ordered: true,
              items: [[{ type: 'code', content: 'item `start' }]],
            },
            outerParagraph,
          ],
        ],
      },
    ])
    expect(
      compileMarkdownToRenderUnits(
        `- >     item \`start\n    end\`\n${inlinePlayer}\nend\``,
      ),
    ).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          [
            {
              type: 'blockquote',
              children: [{ type: 'code', content: 'item `start' }],
            },
            outerParagraph,
          ],
        ],
      },
    ])
    for (const body of [
      `- 1.     item \`start\n    \`z\n${inlinePlayer}\nend\``,
      `- >     item \`start\n    \`z\n${inlinePlayer}\nend\``,
    ]) {
      expect(compileMarkdownToRenderUnits(body)).toEqual([
        {
          type: 'list',
          ordered: false,
          items: [
            [
              body.includes('1.     ')
                ? {
                    type: 'list',
                    ordered: true,
                    items: [[{ type: 'code', content: 'item `start' }]],
                  }
                : {
                    type: 'blockquote',
                    children: [{ type: 'code', content: 'item `start' }],
                  },
              {
                type: 'paragraph',
                children: [
                  {
                    type: 'code',
                    text: 'z <OnlinePlayer type="audio" link="./assets/example.mp3" /> end',
                  },
                ],
              },
            ],
          ],
        },
      ])
    }
    for (const body of [
      `- 1.     item \`start\n\tend\`\n${inlinePlayer}\nend\``,
      `- >     item \`start\n\tend\`\n${inlinePlayer}\nend\``,
      `> - 1.     item \`start\n>     end\`\n${inlinePlayer}\nend\``,
      `> - >     item \`start\n>     end\`\n${inlinePlayer}\nend\``,
      `- - -     item \`start\n      end\`\n${inlinePlayer}\nend\``,
    ]) {
      const units = compileMarkdownToRenderUnits(body)
      const json = JSON.stringify(units)
      expect(json).not.toContain('"name":"OnlinePlayer"')
      expect(json).toContain('"type":"code"')
      expect(json).toContain('item `start')
      expect(json).toContain('<OnlinePlayer')
    }
  })

  it('keeps setext heading backticks out of following components', () => {
    expect(
      compileMarkdownToRenderUnits(
        'One `\n=====\n<Box>\n  <Notice>\n    <Button href="./assets/only.pdf">`Download`</Button>\n  </Notice>\n</Box>',
      ),
    ).toEqual([
      {
        type: 'heading',
        level: 1,
        children: [{ type: 'text', text: 'One `' }],
      },
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'component',
            name: 'Notice',
            props: {},
            children: [
              {
                type: 'component',
                name: 'Button',
                props: { href: './assets/only.pdf' },
                children: [
                  {
                    type: 'paragraph',
                    children: [{ type: 'code', text: 'Download' }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ])
  })

  it('rejects reverse interactive nesting and multiple Button paragraphs', () => {
    expectDiagnostic(
      '[<Button href="/about/">inner</Button>](/news/)',
      'INVALID_COMPONENT_PLACEMENT',
      /Links cannot contain <Button>/,
    )
    expectDiagnostic(
      '[**<Button href="/about/">inner</Button>**](/news/)',
      'INVALID_COMPONENT_PLACEMENT',
      /Links cannot contain <Button>/,
    )
    expectDiagnostic(
      '<Button href="/news/">**[Nested](/news/)**</Button>',
      'INVALID_COMPONENT_PLACEMENT',
      /cannot contain links/,
    )
    expectDiagnostic(
      '<Button href="/news/"><OnlinePlayer type="audio" link="/media/a.mp3" /></Button>',
      'INVALID_COMPONENT_PLACEMENT',
      /only allows non-interactive inline content|cannot contain component|cannot contain links/,
    )
    expectDiagnostic(
      '<Button href="/news/">\nFirst\n\nSecond\n</Button>',
      'INVALID_COMPONENT_PLACEMENT',
      /only one inline content paragraph/,
    )
    expect(
      compileMarkdownToRenderUnits(
        'Go <Button href="/releases/">**browse**</Button> now.',
      ),
    ).toHaveLength(1)
  })


  it('preserves multiline component tags with inline body after the closing angle bracket', () => {
    expect(
      compileMarkdownToRenderUnits(`<Button
  href="./assets/only.pdf">MyDownload</Button>

<Notice
  title="Tip">MyNotice</Notice>`),
    ).toEqual([
      {
        type: 'component',
        name: 'Button',
        props: { href: './assets/only.pdf' },
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'MyDownload' }],
          },
        ],
      },
      {
        type: 'component',
        name: 'Notice',
        props: { title: 'Tip' },
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'MyNotice' }],
          },
        ],
      },
    ])
  })

  it('keeps fenced code semantics inside naturally indented nested components', () => {
    expect(
      compileMarkdownToRenderUnits(`<Box>
  <Notice>
    \`\`\`ts
    const x = 1
    \`\`\`
  </Notice>
</Box>`),
    ).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'component',
            name: 'Notice',
            props: {},
            children: [
              {
                type: 'code',
                language: 'ts',
                content: 'const x = 1',
              },
            ],
          },
        ],
      },
    ])

    expect(
      compileMarkdownToRenderUnits(`<TabView>
  <TabPanel label="Code">
    \`\`\`ts
      const a = 1
    const b = 2
    \`\`\`
  </TabPanel>
</TabView>`),
    ).toEqual([
      {
        type: 'component',
        name: 'TabView',
        props: {},
        children: [
          {
            type: 'component',
            name: 'TabPanel',
            props: { label: 'Code' },
            children: [
              {
                type: 'code',
                language: 'ts',
                content: '  const a = 1\nconst b = 2',
              },
            ],
          },
        ],
      },
    ])

    expect(
      compileMarkdownToRenderUnits(`<Box>
  <Notice>
    \`\`\`md
  <Figure src="./assets/no.png"/>
    \`\`\`
    <Divider/>
  </Notice>
</Box>`),
    ).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'component',
            name: 'Notice',
            props: {},
            children: [
              {
                type: 'code',
                language: 'md',
                content: '<Figure src="./assets/no.png"/>',
              },
              {
                type: 'component',
                name: 'Divider',
                props: {},
                children: [],
              },
            ],
          },
        ],
      },
    ])

    expect(
      compileMarkdownToRenderUnits(`<Box>
  <Notice>
    \`\`\`md
<!--
    \`\`\`
  </Notice>
</Box>

<Divider/>`),
    ).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'component',
            name: 'Notice',
            props: {},
            children: [
              {
                type: 'code',
                language: 'md',
                content: '<!--',
              },
            ],
          },
        ],
      },
      {
        type: 'component',
        name: 'Divider',
        props: {},
        children: [],
      },
    ])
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

  it('diagnoses malformed HTML constructs instead of recursing forever', () => {
    expectDiagnostic('<!-- comment', 'MALFORMED_HTML', /Unterminated HTML comment/)
    expectDiagnostic('<!DOCTYPE html>', 'RAW_HTML_NOT_ALLOWED', /declaration/)
    expectDiagnostic('<?xml version="1.0"?>', 'RAW_HTML_NOT_ALLOWED', /processing instruction/)
    expectDiagnostic('<Divider', 'MALFORMED_HTML', /Unterminated HTML tag|Malformed HTML tag/)
    expectDiagnostic('<Box attr="x>', 'MALFORMED_HTML', /Unterminated HTML tag/)
  })

  it('respects code, autolink and reference contexts inside components', () => {
    expect(
      compileMarkdownToRenderUnits('<Box>\n`<Divider/>`\n</Box>'),
    ).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'code', text: '<Divider/>' }],
          },
        ],
      },
    ])

    expect(
      compileMarkdownToRenderUnits(
        '<Box>\n```md\n<Figure src="./assets/no.png" />\n```\n</Box>',
      ),
    ).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'code',
            language: 'md',
            content: '<Figure src="./assets/no.png" />',
          },
        ],
      },
    ])

    const autolink = compileMarkdownToRenderUnits(
      '<Box>\n<https://example.com>\n</Box>',
    )
    expect(autolink).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'link',
                href: 'https://example.com',
                children: [{ type: 'text', text: 'https://example.com' }],
              },
            ],
          },
        ],
      },
    ])

    const references = compileMarkdownToRenderUnits(
      `<Box>
[link][ref]

![image][img]
</Box>

[ref]: /target/
[img]: ./assets/pic.png
`,
    )
    expect(references).toEqual([
      {
        type: 'component',
        name: 'Box',
        props: {},
        children: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'link',
                href: '/target/',
                children: [{ type: 'text', text: 'link' }],
              },
            ],
          },
          {
            type: 'paragraph',
            children: [
              {
                type: 'image',
                src: './assets/pic.png',
                alt: 'image',
              },
            ],
          },
        ],
      },
    ])
  })

  it('normalizes kebab-case props and validates schema semantics', () => {
    expect(
      compileMarkdownToRenderUnits(
        '<AlbumTracklist show-artist="false" :show-desc="true" />',
      ),
    ).toEqual([
      {
        type: 'component',
        name: 'AlbumTracklist',
        props: { showArtist: false, showDesc: true },
        children: [],
      },
    ])
    expectDiagnostic(
      '<Button href="javascript:alert(1)">Click</Button>',
      'UNSAFE_LINK_URL',
      /Unsafe/,
    )
    expect(compileMarkdownToRenderUnits('[bad](javascript:alert(1))')).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: '[bad](javascript:alert(1))' }],
      },
    ])
    expectDiagnostic(
      '<Figure src="" />',
      'INVALID_COMPONENT_PROP',
      /non-empty/,
    )
    expectDiagnostic(
      '<Accordion label="A" label="B">Body</Accordion>',
      'DUPLICATE_COMPONENT_PROP',
      /Duplicate prop "label"/,
    )
    expectDiagnostic(
      '<AlbumTracklist showArtist="true" :showArtist="false" />',
      'DUPLICATE_COMPONENT_PROP',
      /Duplicate prop "showArtist"/,
    )
    expectDiagnostic(
      '<Notice __proto__="x">Body</Notice>',
      'INVALID_COMPONENT_PROP',
      /Invalid prop name/,
    )
    expectDiagnostic(
      '<Notice constructor="x">Body</Notice>',
      'UNKNOWN_COMPONENT_PROP',
      /Unknown prop "constructor"/,
    )
  })

  it('enforces component placement and child boundaries', () => {
    expectDiagnostic(
      'a <Box>b</Box> c',
      'INVALID_COMPONENT_PLACEMENT',
      /<Box> must be used as a block/,
    )
    expectDiagnostic(
      '<TabPanel label="Orphan">Body</TabPanel>',
      'INVALID_COMPONENT_PLACEMENT',
      /must be placed inside <TabView>/,
    )
    expectDiagnostic(
      '<TabView>\n<Box>Not a panel</Box>\n</TabView>',
      'INVALID_COMPONENT_PLACEMENT',
      /does not allow child component <Box>/,
    )
    expectDiagnostic(
      '<ButtonGroup>\n<Box>Bad</Box>\n</ButtonGroup>',
      'INVALID_COMPONENT_PLACEMENT',
      /does not allow child component <Box>/,
    )
    expect(
      compileMarkdownToRenderUnits(
        '<TabView>\n<TabPanel label="One">\n<OnlinePlayer type="audio" link="/media/a.mp3" />\n</TabPanel>\n</TabView>',
      ),
    ).toHaveLength(1)
  })


  it('reuses cached tokens and render units for repeated compiler passes', () => {
    const body = '# Cached\n\n![A](./assets/a.webp)'
    const first = compileMarkdownToRenderUnitsCached(body, {
      path: '/content/cached.md',
    })
    const second = compileMarkdownToRenderUnitsCached(body, {
      path: '/content/cached.md',
    })
    expect(second).toBe(first)
    expect(
      tokenizeMarkdownCached(body, { path: '/content/cached.md' }),
    ).toBe(tokenizeMarkdownCached(body, { path: '/content/cached.md' }))
    expect(
      compileMarkdownToRenderUnitsCached(body, {
        path: '/content/other.md',
      }),
    ).not.toBe(first)
    expect(Object.isFrozen(first)).toBe(true)
    expect(Object.isFrozen(first[0])).toBe(true)
  })

  it('keeps the markdown cache bounded with LRU behavior for more than 512 bodies', () => {
    const bodies = Array.from(
      { length: 513 },
      (_, index) => `# Entry ${index}`,
    )
    const compiled = bodies.map((body, index) =>
      compileMarkdownToRenderUnitsCached(body, {
        path: `/content/cache-${index}.md`,
      }),
    )
    const recent = compileMarkdownToRenderUnitsCached(bodies[512]!, {
      path: '/content/cache-512.md',
    })
    expect(recent).toBe(compiled[512])
    const secondRecent = compileMarkdownToRenderUnitsCached(bodies[1]!, {
      path: '/content/cache-1.md',
    })
    expect(secondRecent).toBe(compiled[1])
    const firstAgain = compileMarkdownToRenderUnitsCached(bodies[0]!, {
      path: '/content/cache-0.md',
    })
    expect(firstAgain).not.toBe(compiled[0])
  })

})
