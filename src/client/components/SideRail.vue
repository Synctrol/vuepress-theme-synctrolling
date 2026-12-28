<script setup lang="ts">
import { computed } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import LanguageTag from './LanguageTag.vue'
import SiteBrand from './SiteBrand.vue'
import SiteNav from './SiteNav.vue'
import SocialLinks from './SocialLinks.vue'

const context = useSynctrol()
const homeHref = computed(() =>
  joinPublicPath(normalizeBase(context.base.value), '/'),
)
</script>

<template>
  <aside class="syn-rail" aria-label="Sidebar">
    <a
      class="syn-rail__brand"
      :href="homeHref"
      :aria-label="context.messages.value.home"
    >
      <SiteBrand />
    </a>
    <SiteNav variant="rail" />
    <div class="syn-rail__bottom">
      <SocialLinks />
      <span class="syn-rail__sep" aria-hidden="true" />
      <LanguageTag />
    </div>
  </aside>
</template>
