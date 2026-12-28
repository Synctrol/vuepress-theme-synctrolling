<script setup lang="ts">
import { computed } from 'vue'
import { resolveMultilanguage } from '../../shared/multilanguage.js'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'

const context = useSynctrol()

function resolveIcon(icon: string): string {
  if (icon.startsWith('/') && !icon.startsWith('//')) {
    return joinPublicPath(normalizeBase(context.base.value), icon)
  }
  return icon
}

function iconStyle(icon: string) {
  return { '--syn-social-icon': `url("${icon}")` }
}

const items = computed(() =>
  context.theme.socialLinks.items.map((item) => ({
    href: item.url,
    icon: resolveIcon(item.icon),
    label: resolveMultilanguage(
      item.label,
      context.locale.value,
      context.theme.mainLocale,
    ).text,
  })),
)
</script>

<template>
  <ul class="syn-socials" aria-label="Social links">
    <li v-for="(item, index) in items" :key="index">
      <a
        class="syn-socials__link"
        :href="item.href"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="item.label"
        :title="item.label"
      >
        <span
          class="syn-socials__icon"
          :style="iconStyle(item.icon)"
          aria-hidden="true"
        />
      </a>
    </li>
  </ul>
</template>
