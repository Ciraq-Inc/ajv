<script setup lang="ts">
// Mobile-only (Cloud Till): a bottom sheet for the product card and the customer picker.
// The page keeps the content (and decides when it exists); this is the surface, the scrim and the slide.
// Only `transform` and `opacity` animate, and nothing is blurred.
import { onBeforeUnmount, watch } from 'vue'

const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()

const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') emit('close') }
watch(
  () => props.open,
  (open) => {
    if (open) document.addEventListener('keydown', onKey)
    else document.removeEventListener('keydown', onKey)
  },
  { immediate: true },
)
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="till-sheet-layer" :class="{ 'is-open': open }">
    <div class="till-sheet-scrim" @click="emit('close')" />
    <div class="till-sheet" role="dialog" aria-modal="true" :aria-label="title">
      <div class="till-sheet-grab" aria-hidden="true" />
      <div class="till-sheet-head">
        <h3>{{ title }}</h3>
        <button type="button" class="till-sheet-close" @click="emit('close')">Close</button>
      </div>
      <div class="till-sheet-body"><slot /></div>
    </div>
  </div>
</template>

<style scoped>
.till-sheet-layer {
  position: fixed;
  inset: 0;
  z-index: 90;
  pointer-events: none;
  visibility: hidden;
  transition: visibility 0s linear 0.34s;
  color: #172033;
  color-scheme: only light;
}
.till-sheet-layer.is-open { pointer-events: auto; visibility: visible; transition-delay: 0s; }
.till-sheet-scrim { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.32); opacity: 0; transition: opacity 0.25s ease; }
.till-sheet-layer.is-open .till-sheet-scrim { opacity: 1; }
.till-sheet {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: calc(10px + env(safe-area-inset-bottom));
  max-height: 82%;
  display: flex;
  flex-direction: column;
  padding: 8px 16px 16px;
  border-radius: 32px;
  /* Fully opaque: the page behind must not ghost through (there is no blur to soften it). */
  background: #ffffff;
  border: 1px solid #ffffff;
  box-shadow: 0 -2px 30px -8px rgba(15, 23, 42, 0.35), 0 1px 2px rgba(23, 32, 51, 0.08);
  transform: translateY(120%);
  transition: transform 0.34s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.till-sheet-layer.is-open .till-sheet { transform: none; }
.till-sheet-grab { flex: none; width: 38px; height: 5px; margin: 2px auto 8px; border-radius: 3px; background: var(--pos-purple-edge, #c2aee1); }
.till-sheet-head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.till-sheet-head h3 { margin: 0; font-size: 1rem; font-weight: 650; line-height: 1.25; min-width: 0; overflow-wrap: anywhere; }
.till-sheet .till-sheet-close {
  flex: none;
  height: 36px;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(23, 32, 51, 0.07);
  color: inherit;
  font: inherit;
  font-size: 0.86rem;
  font-weight: 650;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.12s ease-out;
}
.till-sheet .till-sheet-close:active { transform: scale(0.96); }
.till-sheet .till-sheet-close:focus-visible { outline: 3px solid var(--pos-purple, #7851b3); outline-offset: 2px; }
.till-sheet-body { overflow-y: auto; overscroll-behavior: contain; padding: 8px 2px 4px; display: flex; flex-direction: column; gap: 8px; }
@media (prefers-reduced-motion: reduce) {
  .till-sheet, .till-sheet-scrim { transition-duration: 0.01ms; }
}
@media print { .till-sheet-layer { display: none; } }
</style>
