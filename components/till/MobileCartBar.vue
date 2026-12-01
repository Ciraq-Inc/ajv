<script setup lang="ts">
// Mobile-only (Cloud Till): the persistent cart bar as a floating bar of Liquid Glass (glisse-vue).
// The page decides what the button says and does; this only draws it.
import { Button, Glass } from 'glisse-vue'

defineProps<{
  count: number
  total: string
  label: string
  disabled: boolean
  /** Work in flight: the button shows a spinner and takes no presses (guards against double confirms). */
  loading: boolean
  /** A sheet is open: the bar steps out of the way (it would show through the glass) and comes back after. */
  tucked?: boolean
}>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <footer class="till-glass-bar" :class="{ 'is-tucked': tucked }" data-theme="light" aria-label="Persistent cart summary">
    <Glass class="till-glass-bar-glass">
      <div class="till-glass-bar-total" aria-live="polite">
        <span>{{ count }} item{{ count === 1 ? '' : 's' }} · Est. total</span>
        <strong>{{ total }}</strong>
      </div>
      <Button variant="filled" class="till-glass-bar-action" :loading="loading" :disabled="disabled" @click="emit('action')">
        {{ label }}
      </Button>
    </Glass>
  </footer>
</template>

<style scoped>
.till-glass-bar {
  position: fixed;
  z-index: 20;
  left: 12px;
  right: 12px;
  bottom: calc(12px + env(safe-area-inset-bottom));
  --lg-fill: #54205f;
  color: #172033;
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s linear 0s;
}
.till-glass-bar.is-tucked { transform: translateY(140%); visibility: hidden; transition-delay: 0s, 0.3s; }
@media (prefers-reduced-motion: reduce) { .till-glass-bar { transition-duration: 0.01ms; } }
.till-glass-bar-glass {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.6rem 0.6rem 0.6rem 1.1rem;
  border-radius: 999px;
}
.till-glass-bar-total { min-width: 0; flex: 1; }
.till-glass-bar-total span { display: block; font-size: 0.74rem; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.till-glass-bar-total strong { display: block; font-size: 1.15rem; line-height: 1.25; }
.till-glass-bar-action { flex-shrink: 0; }
@media print { .till-glass-bar { display: none; } }
</style>
