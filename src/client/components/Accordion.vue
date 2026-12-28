<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    open?: boolean
  }>(),
  { open: false },
)
</script>

<template>
  <details class="syn-accordion" :open="open">
    <summary class="syn-accordion__header">
      <span class="syn-accordion__label">{{ label }}</span>
      <span class="syn-accordion__indicator" aria-hidden="true"></span>
    </summary>
    <div class="syn-accordion__body" data-testid="accordion-body">
      <slot />
    </div>
  </details>
</template>
