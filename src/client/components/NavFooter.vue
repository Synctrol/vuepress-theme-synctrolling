<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import Divider from './Divider.vue'
import LanguageSwitcher from './LanguageSwitcher.vue'
import LocaleContent from './LocaleContent.vue'
import SocialLinks from './SocialLinks.vue'

const context = useSynctrol()
const units = computed(() => {
  const footer = context.data.value?.footer
  if (footer === undefined) return undefined
  return (
    footer[context.locale.value] ??
    footer[context.theme.mainLocale] ??
    Object.values(footer)[0]
  )
})
</script>

<template>
  <div class="syn-nav-footer">
    <LocaleContent v-if="units !== undefined" :units="units" bare />
    <template v-else>
      <SocialLinks />
      <Divider />
      <LanguageSwitcher />
    </template>
  </div>
</template>
