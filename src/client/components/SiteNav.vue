<script setup lang="ts">
import { computed } from 'vue'
import { resolveMultilanguage } from '../../shared/multilanguage.js'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'

const props = withDefaults(defineProps<{ variant?: 'rail' | 'drawer' }>(), {
  variant: 'rail',
})

const context = useSynctrol()

function normalizeRoute(path: string): string {
  const withoutSuffix = path.split(/[?#]/, 1)[0] ?? ''
  if (withoutSuffix === '' || withoutSuffix === '/') return '/'
  const withLeading = withoutSuffix.startsWith('/')
    ? withoutSuffix
    : `/${withoutSuffix}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

function isActive(current: string, target: string): boolean {
  const currentRoute = normalizeRoute(current)
  const targetRoute = normalizeRoute(target)
  if (targetRoute === '/') return currentRoute === '/'
  return (
    currentRoute === targetRoute || currentRoute.startsWith(targetRoute)
  )
}

const items = computed(() =>
  context.theme.navigation.items.map((item) => {
    const label = resolveMultilanguage(
      item.label,
      context.locale.value,
      context.theme.mainLocale,
    ).text
    const rawHref = resolveMultilanguage(
      item.href,
      context.locale.value,
      context.theme.mainLocale,
    ).text
    const external = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(rawHref)
    const href = external
      ? rawHref
      : joinPublicPath(normalizeBase(context.base.value), rawHref)
    return {
      label:
        external && !label.endsWith('↗') ? `${label} ↗` : label,
      href,
      external,
      active: !external && isActive(context.routePath.value, rawHref),
      target:
        external && context.theme.navigation.externalTarget === '_blank'
          ? '_blank'
          : undefined,
    }
  }),
)
</script>

<template>
  <nav
    class="syn-nav"
    :class="`syn-nav--${props.variant}`"
    aria-label="Primary"
  >
    <a
      v-for="item in items"
      :key="item.href"
      :href="item.href"
      :class="{ 'is-active': item.active, 'is-external': item.external }"
      :aria-current="item.active ? 'page' : undefined"
      :target="item.target"
      :rel="item.target === '_blank' ? 'noopener noreferrer' : undefined"
    >{{ item.label }}</a>
  </nav>
</template>
