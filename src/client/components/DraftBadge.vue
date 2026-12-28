<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <span class="syn-badge syn-badge--draft" data-testid="draft-badge">{{ label }}</span>
</template>
