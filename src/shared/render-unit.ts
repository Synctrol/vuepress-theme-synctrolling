export type LinkTargetKind = 'route' | 'asset' | 'external' | 'fragment'

export interface LinkTarget {
  kind: LinkTargetKind
  /** Final browser URL with the VuePress base applied exactly once where needed. */
  href: string
  /** Router path without base, present for explicit site routes. */
  routePath?: string
  /** Whether the link should carry a download attribute. */
  download?: boolean
}

export type ComponentProps = Record<string, string | boolean>

export type InlineUnit =
  | { type: 'text'; text: string }
  | { type: 'emphasis'; children: InlineUnit[] }
  | { type: 'strong'; children: InlineUnit[] }
  | { type: 'strikethrough'; children: InlineUnit[] }
  | { type: 'code'; text: string }
  | {
      type: 'link'
      href: string
      title?: string
      children: InlineUnit[]
      target?: LinkTarget
    }
  | { type: 'image'; src: string; alt: string; title?: string }
  | { type: 'break' }
  | {
      type: 'component'
      name: string
      props: ComponentProps
      inlineChildren: InlineUnit[]
      propTargets?: Record<string, LinkTarget>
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
      propTargets?: Record<string, LinkTarget>
    }
