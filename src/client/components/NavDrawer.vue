<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { createFocusTrap, type FocusTrap } from '../a11y/focus-trap.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import LanguageTag from './LanguageTag.vue'
import SiteBrand from './SiteBrand.vue'
import SiteNav from './SiteNav.vue'
import SocialLinks from './SocialLinks.vue'

const context = useSynctrol()
const homeHref = computed(() =>
  joinPublicPath(normalizeBase(context.base.value), '/'),
)
const panel = ref<HTMLElement | null>(null)
let trap: FocusTrap | undefined
let restoreFocus: HTMLElement | null = null

function close(): void {
  context.setDrawerOpen(false)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  }
}

function onPanelClick(event: MouseEvent): void {
  const target = event.target as Element | null
  if (target?.closest?.('a[href]')) {
    close()
  }
}

watch(
  () => context.drawerOpen.value,
  async (open) => {
    if (open) {
      restoreFocus =
        typeof document !== 'undefined'
          ? (document.activeElement as HTMLElement | null)
          : null
      await nextTick()
      if (panel.value !== null) {
        panel.value.addEventListener('keydown', onKeydown)
        trap = createFocusTrap(panel.value, { restoreFocus })
        trap.activate()
      }
    } else {
      panel.value?.removeEventListener('keydown', onKeydown)
      trap?.deactivate()
      trap = undefined
      restoreFocus = null
    }
  },
)

onBeforeUnmount(() => {
  panel.value?.removeEventListener('keydown', onKeydown)
  trap?.deactivate()
})
</script>

<template>
  <Transition name="syn-drawer-fade">
    <div
      v-if="context.drawerOpen.value"
      class="syn-drawer"
      role="dialog"
      aria-modal="true"
      :aria-label="context.messages.value.menu"
      @click.self="close"
    >
    <div
      id="syn-nav-drawer"
      ref="panel"
      class="syn-drawer__panel"
      @click="onPanelClick"
    >
      <div class="syn-drawer__head">
        <button
          type="button"
          class="syn-drawer__close"
          :aria-label="context.messages.value.close"
          @click="close"
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            aria-hidden="true"
          >
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <a
          class="syn-drawer__brand"
          :href="homeHref"
          :aria-label="context.messages.value.home"
        >
          <SiteBrand mobile />
        </a>
      </div>
      <SiteNav variant="drawer" />
      <div class="syn-drawer__bottom">
        <SocialLinks />
        <span class="syn-rail__sep" aria-hidden="true" />
        <LanguageTag />
      </div>
      </div>
    </div>
  </Transition>
</template>
