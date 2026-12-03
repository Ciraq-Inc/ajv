<script setup lang="ts">
// Mobile-only (Cloud Till): Paid / Credit / Insurance.
// Choosing a type that isn't allowed (Credit without a synced customer) is handled by the page's own
// setSaleType, which explains why; the control then snaps back to the sale's real type.
import { computed } from 'vue'
import TillMobileSegmented from './MobileSegmented.vue'

const props = defineProps<{
  value: number
  locked: boolean
  types: { value: number; label: string }[]
}>()
const emit = defineEmits<{ select: [value: number] }>()

const items = computed(() => props.types.map(type => ({ value: String(type.value), label: type.label })))
</script>

<template>
  <div class="till-sale-type" :class="{ 'is-locked': locked }" :aria-disabled="locked || undefined">
    <TillMobileSegmented
      label="Sale type"
      :items="items"
      :model-value="String(value)"
      @update:model-value="emit('select', Number($event))"
    />
  </div>
</template>

<style scoped>
.till-sale-type { display: flex; margin-bottom: 0.75rem; }
.till-sale-type.is-locked { opacity: 0.55; pointer-events: none; }
</style>
