<script setup lang="ts">
// Mobile-only (Cloud Till): the "New sale / Sale history" switch as Liquid Glass (glisse-vue).
import { computed } from 'vue'
import { SegmentedControl } from 'glisse-vue'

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
  <div class="till-glass-nav" data-theme="light" :style="{ '--till-tabs': items.length }">
    <SegmentedControl
      aria-label="Till views"
      :items="items"
      :model-value="current"
      @update:model-value="emit('select', $event as 'sale' | 'history')"
    />
  </div>
</template>

<style scoped>
/* Full width: glisse's tabs are a fixed 84px, so share the row between them (its thumb and lens follow the variable). */
/* A size container has no width of its own, so it must be given the whole row (the header wraps its children). */
/* overflow-x: clip - glisse's lensed tab labels reach a few px past the control and would make the page scroll sideways. */
.till-glass-nav { display: flex; container-type: inline-size; flex: 1 1 100%; width: 100%; overflow-x: clip; }
.till-glass-nav :deep(.lg-segmented) { flex: 1; min-width: 0; --lg-tab-width: calc(100cqw / var(--till-tabs)); }
</style>
