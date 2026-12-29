export type ComponentPropSpec =
  | {
      type: 'string'
      required?: boolean
      values?: readonly string[]
    }
  | { type: 'boolean' }

/**
 * Explicit Markdown component prop contract. Unknown, missing required, or
 * mistyped props fail the build instead of being forwarded blindly to Vue.
 */
export const COMPONENT_PROP_SPECS: Record<
  string,
  Record<string, ComponentPropSpec>
> = {
  Button: {
    href: { type: 'string' },
    arrow: { type: 'boolean' },
  },
  ButtonGroup: {
    align: {
      type: 'string',
      values: ['left', 'center', 'right', 'stretch'],
    },
  },
  Box: {},
  Notice: {
    type: { type: 'string', values: ['info', 'warning', 'success'] },
    title: { type: 'string' },
  },
  Accordion: {
    label: { type: 'string', required: true },
    open: { type: 'boolean' },
  },
  Divider: {},
  Figure: {
    src: { type: 'string', required: true },
    alt: { type: 'string' },
    caption: { type: 'string' },
  },
  TabView: {},
  TabPanel: {
    label: { type: 'string', required: true },
  },
  AlbumTracklist: {
    showArtist: { type: 'boolean' },
    showDesc: { type: 'boolean' },
  },
  AlbumCredit: {},
  GiftItem: {
    id: { type: 'string', required: true },
  },
  OnlinePlayer: {
    type: { type: 'string', required: true },
    link: { type: 'string', required: true },
    label: { type: 'string' },
  },
}
