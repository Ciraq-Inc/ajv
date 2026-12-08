<script setup lang="ts">
// Mobile-only (Cloud Till): a pill button that drops in where the page has a plain <button>.
// Attributes (class, type, disabled, aria-*, @click) go to the inner <button>. The wrapper is `display: contents` so the
// page's own scoped `button` styles, which would otherwise leak onto a child component's root, never reach it.
// Plain CSS only: the press is a `transform` on :active, so it answers on touch-down with no JavaScript.
import { computed, useAttrs } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  variant?: 'glass' | 'filled'
  size?: 'sm' | 'md' | 'lg'
  destructive?: boolean
  loading?: boolean
}>()
const attrs = useAttrs()
// A button that is working takes no presses (guards against a double confirm), whatever the page says.
const blocked = computed(() => props.loading || (attrs.disabled !== undefined && attrs.disabled !== false))
</script>

<template>
  <span class="till-btn-wrap">
    <button
      type="button"
      v-bind="attrs"
      class="till-btn"
      :class="[`is-${variant ?? 'glass'}`, `is-${size ?? 'sm'}`, { 'is-destructive': destructive }]"
      :disabled="blocked"
      :aria-busy="loading || undefined"
    >
      <span v-if="loading" class="till-btn-spin" aria-hidden="true" />
      <slot />
    </button>
  </span>
</template>

<style scoped>
.till-btn-wrap { display: contents; }
/* Selectors are `.till-btn.till-btn` (two classes + the scope attribute) so they outrank the page's own
   `button.ghost-btn` / `button` rules, which leak onto this root because the page's scope id is inherited. */
.till-btn.till-btn {
  --tb-h: 36px;
  --tb-px: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
  height: var(--tb-h);
  min-height: var(--tb-h);
  min-width: var(--tb-h);
  padding: 0 var(--tb-px);
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  background: #ffffff;
  color: #172033;
  box-shadow: 0 1px 2px rgba(23, 32, 51, 0.1), inset 0 0 0 1px rgba(23, 32, 51, 0.05);
  font: inherit;
  font-size: 0.86rem;
  font-weight: 650;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
  /* transform and colours only: nothing here changes layout */
  transition: transform 0.12s ease-out, background-color 0.15s ease, opacity 0.15s ease;
}
.till-btn.till-btn.is-md { --tb-h: 44px; --tb-px: 18px; font-size: 0.95rem; }
.till-btn.till-btn.is-lg { --tb-h: 48px; --tb-px: 22px; font-size: 1rem; }

.till-btn.till-btn.is-filled {
  background: var(--pos-purple, #7851b3);
  border-color: var(--pos-purple, #7851b3);
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
}
.till-btn.till-btn.is-destructive { color: #be123c; }
.till-btn.till-btn.is-filled.is-destructive { background: #be123c; border-color: #be123c; color: #ffffff; box-shadow: 0 2px 8px rgba(190, 18, 60, 0.28); }

.till-btn.till-btn:active:not(:disabled) { transform: scale(0.96); }
.till-btn.till-btn:disabled { opacity: 0.5; cursor: not-allowed; }
/* A disabled filled button is plain grey, not a faded brand colour. */
.till-btn.till-btn.is-filled:disabled { opacity: 1; background: #e2e8f0; border-color: #e2e8f0; color: #94a3b8; box-shadow: none; }
.till-btn.till-btn:focus-visible { outline: 3px solid var(--pos-purple, #7851b3); outline-offset: 2px; }

/* Hover only where a pointer can hover: on a phone it would stick after a tap. */
@media (hover: hover) and (pointer: fine) {
  .till-btn.till-btn.is-glass:hover:not(:disabled) { background: #f8fafc; }
  .till-btn.till-btn.is-filled:hover:not(:disabled) { background: var(--pos-purple-dark, #5e3d96); border-color: var(--pos-purple-dark, #5e3d96); }
}

.till-btn-spin {
  flex: none;
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: till-btn-spin 0.7s linear infinite;
}
@keyframes till-btn-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .till-btn.till-btn { transition: none; }
  .till-btn-spin { animation-duration: 1.8s; }
}
</style>
