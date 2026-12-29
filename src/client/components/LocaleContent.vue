<script setup lang="ts">
import { h, type VNode } from 'vue'
import type {
  ComponentProps,
  InlineUnit,
  LinkTarget,
  RenderUnit,
} from '../../shared/render-unit.js'
import { safeLinkHref } from '../../shared/url-policy.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import Accordion from './Accordion.vue'
import AlbumCredit from './release/AlbumCredit.vue'
import AlbumTracklist from './release/AlbumTracklist.vue'
import Box from './Box.vue'
import Button from './Button.vue'
import ButtonGroup from './ButtonGroup.vue'
import Divider from './Divider.vue'
import Figure from './Figure.vue'
import LanguageSwitcher from './LanguageSwitcher.vue'
import Member from './Member.vue'
import Notice from './Notice.vue'
import Social from './Social.vue'
import SocialLinks from './SocialLinks.vue'
import GiftItem from './release/GiftItem.vue'
import OnlinePlayer from './OnlinePlayer.vue'
import TabPanel from './release/TabPanel.vue'
import TabView from './release/TabView.vue'

const props = withDefaults(
  defineProps<{ units: RenderUnit[]; bare?: boolean }>(),
  { bare: false },
)

const context = useSynctrol()

const componentMap = {
  Button,
  ButtonGroup,
  Box,
  Notice,
  Accordion,
  Divider,
  LanguageSwitcher,
  SocialLinks,
  Figure,
  Member,
  Social,
  TabView,
  TabPanel,
  AlbumTracklist,
  AlbumCredit,
  GiftItem,
  OnlinePlayer,
} as const

type ComponentName = keyof typeof componentMap

function renderInline(units: InlineUnit[]): Array<VNode | string> {
  return units.map((unit) => {
    switch (unit.type) {
      case 'text':
        return unit.text
      case 'emphasis':
        return h('em', renderInline(unit.children))
      case 'strong':
        return h('strong', renderInline(unit.children))
      case 'strikethrough':
        return h('del', renderInline(unit.children))
      case 'code':
        return h('code', unit.text)
      case 'link': {
        const href = safeLinkHref(unit.href)
        return h(
          'a',
          {
            ...(href === undefined ? {} : { href }),
            ...(unit.title === undefined ? {} : { title: unit.title }),
            ...(unit.target?.routePath === undefined
              ? {}
              : { 'data-syn-route': unit.target.routePath }),
            ...(unit.target?.download ? { download: '' } : {}),
          },
          renderInline(unit.children),
        )
      }
      case 'image':
        return h('img', {
          src: unit.src,
          alt: unit.alt,
          ...(unit.title === undefined ? {} : { title: unit.title }),
          loading: 'lazy',
        })
      case 'break':
        return h('br')
      case 'component':
        return renderComponent(
          unit.name,
          unit.props,
          undefined,
          unit.inlineChildren,
          unit.propTargets,
        )
    }
  })
}

function unwrapForButton(children: RenderUnit[]): Array<VNode | string> {
  if (children.length === 0) return []
  if (children.every((child) => child.type === 'paragraph')) {
    return children.flatMap((child) =>
      child.type === 'paragraph' ? renderInline(child.children) : [],
    )
  }
  return renderBlocks(children)
}

function renderComponent(
  name: string,
  componentProps: ComponentProps,
  children?: RenderUnit[],
  inlineChildren?: InlineUnit[],
  propTargets?: Record<string, LinkTarget>,
): VNode {
  const component = componentMap[name as ComponentName]
  if (component === undefined) {
    return h('span', { class: 'syn-unknown-component' }, name)
  }
  const normalized: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(componentProps)) {
    normalized[key] = value
  }
  if (name === 'Button') {
    const target = propTargets?.href
    if (target?.routePath !== undefined) normalized.routePath = target.routePath
    if (target?.download) normalized.download = true
  }
  if (children !== undefined) {
    return h(
      component as never,
      normalized,
      name === 'Button' || name === 'ButtonGroup'
        ? { default: () => unwrapForButton(children) }
        : { default: () => renderBlocks(children) },
    )
  }
  if (inlineChildren !== undefined) {
    return h(component as never, normalized, {
      default: () =>
        inlineChildren.length === 1 &&
        inlineChildren[0]!.type === 'text'
          ? inlineChildren[0]!.text
          : renderInline(inlineChildren),
    })
  }
  return h(component as never, normalized)
}

function renderBlocks(units: RenderUnit[]): Array<VNode | string> {
  return units.map((unit) => {
    switch (unit.type) {
      case 'paragraph':
        return h('p', renderInline(unit.children))
      case 'heading':
        return h(`h${unit.level}`, renderInline(unit.children))
      case 'list':
        return h(
          unit.ordered ? 'ol' : 'ul',
          unit.items.map((item) => h('li', renderBlocks(item))),
        )
      case 'blockquote':
        return h('blockquote', renderBlocks(unit.children))
      case 'code':
        return h(
          'pre',
          h(
            'code',
            {
              ...(unit.language === undefined
                ? {}
                : { class: `language-${unit.language}` }),
            },
            unit.content,
          ),
        )
      case 'hr':
        return h('hr')
      case 'table': {
        const cellStyle = (column: number) => {
          const align = unit.align[column]
          return align === null || align === undefined
            ? undefined
            : { textAlign: align }
        }
        return h(
          'div',
          { class: 'syn-table-wrap' },
          h('table', [
            h(
              'thead',
              h(
                'tr',
                unit.head.map((cell, column) =>
                  h(
                    'th',
                    { style: cellStyle(column) },
                    renderInline(cell),
                  ),
                ),
              ),
            ),
            h(
              'tbody',
              unit.rows.map((row) =>
                h(
                  'tr',
                  row.map((cell, column) =>
                    h(
                      'td',
                      { style: cellStyle(column) },
                      renderInline(cell),
                    ),
                  ),
                ),
              ),
            ),
          ]),
        )
      }
      case 'component':
        return renderComponent(unit.name, unit.props, unit.children, undefined, unit.propTargets)
    }
  })
}

const RenderContent = () =>
  h(
    'div',
    { class: props.bare ? 'syn-nav-footer__content' : 'syn-content' },
    renderBlocks(props.units),
  )
</script>

<template>
  <component :is="RenderContent" />
</template>
