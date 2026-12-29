export type ComponentProps = Record<string, string | boolean>

export type InlineUnit =
  | { type: 'text'; text: string }
  | { type: 'emphasis'; children: InlineUnit[] }
  | { type: 'strong'; children: InlineUnit[] }
  | { type: 'strikethrough'; children: InlineUnit[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; title?: string; children: InlineUnit[] }
  | { type: 'image'; src: string; alt: string; title?: string }
  | { type: 'break' }
  | {
      type: 'component'
      name: string
      props: ComponentProps
      inlineChildren: InlineUnit[]
    }

export type RenderUnit =
  | { type: 'paragraph'; children: InlineUnit[] }
  | {
      type: 'heading'
      level: 1 | 2 | 3 | 4 | 5 | 6
      children: InlineUnit[]
    }
  | { type: 'list'; ordered: boolean; items: RenderUnit[][] }
  | { type: 'blockquote'; children: RenderUnit[] }
  | { type: 'code'; language?: string; content: string }
  | { type: 'hr' }
  | {
      type: 'table'
      head: InlineUnit[][]
      rows: InlineUnit[][][]
      align: Array<'left' | 'center' | 'right' | null>
    }
  | {
      type: 'component'
      name: string
      props: ComponentProps
      children: RenderUnit[]
    }
