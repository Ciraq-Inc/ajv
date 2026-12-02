<script setup lang="ts">
// Mobile-only (Cloud Till): a full-width segmented switch (shared by MobileViewNav and MobileSaleType).
// Plain CSS: the highlighted pill is one element that slides with `transform`, so choosing a tab animates on the
// compositor and never touches layout. `modelValue` null means no tab is current (the thumb fades out).
import { computed } from 'vue'

const props = defineProps<{
  items: { value: string; label: string }[]
  modelValue: string | null
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const index = computed(() => props.items.findIndex(item => item.value === props.modelValue))
const thumbStyle = computed(() => ({
  width: `calc((100% - 8px) / ${props.items.length})`,
  transform: `translateX(${Math.max(index.value, 0) * 100}%)`,
  opacity: index.value < 0 ? 0 : 1,
}))
const gridStyle = computed(() => ({ gridTemplateColumns: `repeat(${props.items.length}, minmax(0, 1fr))` }))
</script>

<template>
  <div class="till-seg" role="tablist" :aria-label="label" :style="gridStyle">
    <span class="till-seg-thumb" :style="thumbStyle" aria-hidden="true" />
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      role="tab"
      class="till-seg-tab"
      :class="{ 'is-current': item.value === modelValue }"
      :aria-selected="item.value === modelValue"
      @click="emit('update:modelValue', item.value)"
    >
      {{ item.label }}
    </button>
  </div>
</template>

<style scoped>
.till-seg {
  position: relative;
  display: grid;
  width: 100%;
  box-sizing: border-box;
  padding: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 1px 2px rgba(23, 32, 51, 0.06), inset 0 0 0 1px rgba(23, 32, 51, 0.05);
}
.till-seg-thumb {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(23, 32, 51, 0.16), 0 4px 12px -4px rgba(84, 32, 95, 0.28);
  /* transform and opacity only */
  transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.15s ease;
  pointer-events: none;
}
.till-seg .till-seg-tab {
  position: relative;
  z-index: 1;
  min-width: 0;
  height: 40px;
  min-height: 40px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #475569;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
  transition: color 0.18s ease;
}
.till-seg .till-seg-tab.is-current { color: #54205f; }
.till-seg .till-seg-tab:focus-visible { outline: 3px solid #6d28d9; outline-offset: -3px; }
@media (prefers-reduced-motion: reduce) {
  .till-seg-thumb, .till-seg .till-seg-tab { transition-duration: 0.01ms; }
}
</style>
