<script setup lang="ts">
// Mobile-only (Cloud Till): the "New sale / Sale history" switch.
import { computed } from 'vue'
import TillMobileSegmented from './MobileSegmented.vue'

const props = defineProps<{
  view: 'sale' | 'history' | 'receipt'
  /** Lines in the current sale; shown beside "New sale". */
  count: number
}>()
const emit = defineEmits<{ select: [view: 'sale' | 'history'] }>()

const items = computed(() => [
  { value: 'sale', label: props.count ? `New sale · ${props.count}` : 'New sale' },
  { value: 'history', label: 'Sale history' },
])
// On a receipt neither tab is the current page, as on desktop.
const current = computed(() => (props.view === 'receipt' ? null : props.view))
</script>

<template>
  <div class="till-nav">
    <TillMobileSegmented
      label="Till views"
      :items="items"
      :model-value="current"
      @update:model-value="emit('select', $event as 'sale' | 'history')"
    />
  </div>
</template>

<style scoped>
/* The page's header wraps its children, so the switch is given the whole row. */
.till-nav { display: flex; flex: 1 1 100%; width: 100%; }
</style>
