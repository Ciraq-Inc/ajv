<script setup lang="ts">
// Mobile-only (Cloud Till): Paid / Credit / Insurance as Liquid Glass (glisse-vue).
// Choosing a type that isn't allowed (Credit without a synced customer) is handled by the page's own
// setSaleType, which explains why; the control then snaps back to the sale's real type.
import { computed } from 'vue'
import { SegmentedControl } from 'glisse-vue'

const props = defineProps<{
  value: number
  locked: boolean
  types: { value: number; label: string }[]
}>()
const emit = defineEmits<{ select: [value: number] }>()

const items = computed(() => props.types.map(type => ({ value: String(type.value), label: type.label })))
</script>

<template>
  <div class="till-glass-sale-type" :class="{ 'is-locked': locked }" data-theme="light" :style="{ '--till-tabs': items.length }" :aria-disabled="locked || undefined">
    <SegmentedControl
      aria-label="Sale type"
      :items="items"
      :model-value="String(value)"
      @update:model-value="emit('select', Number($event))"
    />
  </div>
</template>

<style scoped>
/* Full width: share the row between the tabs (see MobileViewNav). */
/* overflow-x: clip - glisse's lensed tab labels reach a few px past the control and would make the page scroll sideways. */
.till-glass-sale-type { display: flex; container-type: inline-size; margin-bottom: 0.75rem; overflow-x: clip; }
.till-glass-sale-type :deep(.lg-segmented) { flex: 1; min-width: 0; --lg-tab-width: calc(100cqw / var(--till-tabs)); }
.till-glass-sale-type.is-locked { opacity: 0.55; pointer-events: none; }
</style>
