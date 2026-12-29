export type ComponentPropSpec =
  | {
      type: 'string'
      required?: boolean
      nonEmpty?: boolean
    }
  | { type: 'boolean' }
  | {
      type: 'enum'
      values: readonly string[]
      required?: boolean
    }
  | {
      type: 'asset'
      required?: boolean
      nonEmpty?: boolean
    }
  | {
      type: 'link'
      required?: boolean
      nonEmpty?: boolean
    }

export type ComponentPlacement = 'block' | 'inline' | 'both'

export interface ComponentStructureSpec {
  placement: ComponentPlacement
  allowedParents?: readonly string[]
  allowedChildren?: readonly string[]
}

/**
 * Explicit Markdown component prop contract. Unknown, missing required, or
 * mistyped props fail the build instead of being forwarded blindly to Vue.
 */
export const COMPONENT_PROP_SPECS: Record<
  string,
  Record<string, ComponentPropSpec>
> = {
  Button: {
    href: { type: 'link' },
    arrow: { type: 'boolean' },
  },
  ButtonGroup: {
    align: {
      type: 'enum',
      values: ['left', 'center', 'right', 'stretch'],
    },
  },
  Box: {},
  Notice: {
    type: { type: 'enum', values: ['info', 'warning', 'success'] },
    title: { type: 'string' },
  },
  Accordion: {
    label: { type: 'string', required: true, nonEmpty: true },
    open: { type: 'boolean' },
  },
  Divider: {},
  LanguageSwitcher: {},
  SocialLinks: {},
  Figure: {
    src: { type: 'asset', required: true, nonEmpty: true },
    alt: { type: 'string' },
    caption: { type: 'string' },
  },
  Member: {
    name: { type: 'string', required: true, nonEmpty: true },
    avatar: { type: 'asset', required: true, nonEmpty: true },
  },
  Social: {
    icon: { type: 'asset', required: true, nonEmpty: true },
    href: { type: 'link', required: true, nonEmpty: true },
    label: { type: 'string', required: true, nonEmpty: true },
  },
  TabView: {},
  TabPanel: {
    label: { type: 'string', required: true, nonEmpty: true },
  },
  AlbumTracklist: {
    showArtist: { type: 'boolean' },
    showDesc: { type: 'boolean' },
  },
  AlbumCredit: {},
  GiftItem: {
    id: { type: 'string', required: true, nonEmpty: true },
  },
  OnlinePlayer: {
    type: { type: 'string', required: true, nonEmpty: true },
    link: { type: 'link', required: true, nonEmpty: true },
    label: { type: 'string' },
  },
}

export const COMPONENT_STRUCTURE_SPECS: Record<
  string,
  ComponentStructureSpec
> = {
  Button: { placement: 'both', allowedChildren: [] },
  ButtonGroup: {
    placement: 'block',
    allowedChildren: ['Button'],
  },
  Box: { placement: 'block' },
  Notice: { placement: 'block' },
  Accordion: { placement: 'block' },
  Divider: { placement: 'block' },
  LanguageSwitcher: { placement: 'both', allowedChildren: [] },
  SocialLinks: { placement: 'block', allowedChildren: [] },
  Figure: { placement: 'block' },
  Member: { placement: 'block' },
  Social: { placement: 'both', allowedChildren: [] },
  TabView: {
    placement: 'block',
    allowedChildren: ['TabPanel'],
  },
  TabPanel: {
    placement: 'block',
    allowedParents: ['TabView'],
  },
  AlbumTracklist: { placement: 'block' },
  AlbumCredit: { placement: 'block' },
  GiftItem: { placement: 'block' },
  OnlinePlayer: { placement: 'block' },
}
