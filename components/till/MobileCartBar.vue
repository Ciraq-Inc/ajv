<script setup lang="ts">
// Mobile-only (Cloud Till): the persistent cart bar, floating at the bottom.
// The page decides what the button says and does; this only draws it. No blur behind it (it would be re-drawn on
// every scroll frame), so the surface is nearly opaque instead.
defineProps<{
  count: number
  total: string
  label: string
  disabled: boolean
  /** Work in flight: the button shows a spinner and takes no presses (guards against double confirms). */
  loading: boolean
  /** A sheet is open: the bar steps out of the way (it would show through the sheet) and comes back after. */
  tucked?: boolean
}>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <footer class="till-bar" :class="{ 'is-tucked': tucked }" aria-label="Persistent cart summary">
    <div class="till-bar-surface">
      <div class="till-bar-total" aria-live="polite">
        <span>{{ count }} item{{ count === 1 ? '' : 's' }} · Est. total</span>
        <strong>{{ total }}</strong>
      </div>
      <button type="button" class="till-bar-action" :disabled="disabled || loading" :aria-busy="loading || undefined" @click="emit('action')">
        <span v-if="loading" class="till-bar-spin" aria-hidden="true" />
        {{ label }}
      </button>
    </div>
  </footer>
</template>

<style scoped>
.till-bar {
  position: fixed;
  z-index: 20;
  left: 12px;
  right: 12px;
  bottom: calc(12px + env(safe-area-inset-bottom));
  color: #172033;
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s linear 0s;
}
.till-bar.is-tucked { transform: translateY(140%); visibility: hidden; transition-delay: 0s, 0.3s; }
.till-bar-surface {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.6rem 0.6rem 0.6rem 1.1rem;
  border-radius: 999px;
  /* Fully opaque: page text scrolls under this bar, and a see-through bar (with no blur to soften it) ghosts that text. */
  background: #ffffff;
  border: 1px solid var(--pos-purple-edge, #c2aee1);
  box-shadow: 0 1px 2px rgba(23, 32, 51, 0.08), 0 10px 28px -10px rgba(120, 81, 179, 0.3);
}
.till-bar-total { min-width: 0; flex: 1; }
.till-bar-total span { display: block; font-size: 0.74rem; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.till-bar-total strong { display: block; font-size: 1.15rem; line-height: 1.25; color: var(--pos-purple, #7851b3); }
.till-bar .till-bar-action {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
  min-height: 44px;
  padding: 0 20px;
  border: 0;
  border-radius: 999px;
  background: var(--pos-purple, #7851b3);
  color: #ffffff;
  font: inherit;
  font-size: 0.95rem;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.12s ease-out, opacity 0.15s ease;
}
.till-bar .till-bar-action:active:not(:disabled) { transform: scale(0.96); }
/* Disabled is plain grey, not a faded brand colour. */
.till-bar .till-bar-action:disabled { background: #e2e8f0; color: #94a3b8; box-shadow: none; cursor: not-allowed; }
.till-bar .till-bar-action:focus-visible { outline: 3px solid var(--pos-purple, #7851b3); outline-offset: 2px; }
.till-bar-spin {
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: till-bar-spin 0.7s linear infinite;
}
@keyframes till-bar-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .till-bar { transition-duration: 0.01ms; }
  .till-bar .till-bar-action { transition: none; }
  .till-bar-spin { animation-duration: 1.8s; }
}
@media print { .till-bar { display: none; } }
</style>
