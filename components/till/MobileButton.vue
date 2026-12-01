<script setup lang="ts">
// Mobile-only (Cloud Till): a Liquid Glass button (glisse-vue) that drops in where the page has a plain <button>.
// Attributes (class, type, disabled, aria-*, @click) go to the glisse Button. The wrapper is `display: contents` so the
// page's own scoped `button` styles, which would otherwise leak onto a child component's root, never reach it.
import { Button } from 'glisse-vue'

defineOptions({ inheritAttrs: false })
defineProps<{
  variant?: 'glass' | 'filled'
  size?: 'sm' | 'md' | 'lg'
  destructive?: boolean
  loading?: boolean
}>()
</script>

<template>
  <span class="till-glass-btn" data-theme="light">
    <Button v-bind="$attrs" :variant="variant" :size="size" :destructive="destructive" :loading="loading"><slot /></Button>
  </span>
</template>

<style scoped>
.till-glass-btn { display: contents; --lg-fill: #54205f; }
</style>
