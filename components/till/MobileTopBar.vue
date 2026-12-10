<script setup lang="ts">
// Mobile-only (Cloud Till): the page's top bar as one pill, with the brand and the catalogue sync button.
import logo from '~/assets/images/rigellogo.png'

defineProps<{
  title: string
  subtitle?: string
  syncLabel: string
  syncState: 'ok' | 'warn' | 'error'
  busy: boolean
}>()
const emit = defineEmits<{ sync: [] }>()
</script>

<template>
  <div class="till-top">
    <div class="till-top-surface">
      <div class="till-top-brand">
        <img class="till-top-mark" :src="logo" alt="RigelOS" />
        <div>
          <b>{{ title }}</b>
          <small v-if="subtitle">{{ subtitle }}</small>
        </div>
      </div>
      <button
        type="button"
        class="till-top-sync"
        :data-state="syncState"
        :disabled="busy"
        :aria-busy="busy || undefined"
        aria-label="Refresh synced RigelOS catalogue"
        @click="emit('sync')"
      >
        <span v-if="busy" class="till-top-spin" aria-hidden="true" />
        <i v-else class="till-top-dot" aria-hidden="true" />{{ syncLabel }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.till-top { color: #172033; }
.till-top-surface {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.45rem 0.5rem 0.45rem 0.9rem;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--pos-purple-edge, #c2aee1);
  box-shadow: 0 1px 2px rgba(23, 32, 51, 0.06), 0 8px 22px -12px rgba(15, 23, 42, 0.12);
}
.till-top-brand { display: flex; align-items: center; gap: 0.55rem; min-width: 0; }
.till-top-brand > div { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }
.till-top-brand b { font-size: 0.95rem; color: var(--pos-purple, #7851b3); }
.till-top-brand small { font-size: 0.7rem; color: #64748b; max-width: 9.5rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.till-top-mark { height: 28px; width: auto; object-fit: contain; flex: none; }
.till-top .till-top-sync {
  flex: none;
  display: inline-flex;
  align-items: center;
  height: 36px;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: var(--pos-purple-soft, #f4f0fa);
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.12s ease-out, opacity 0.15s ease;
}
.till-top .till-top-sync:active:not(:disabled) { transform: scale(0.96); }
.till-top .till-top-sync:disabled { opacity: 0.7; cursor: progress; }
.till-top .till-top-sync:focus-visible { outline: 3px solid var(--pos-purple, #7851b3); outline-offset: 2px; }
.till-top-dot { display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.2); }
.till-top-sync[data-state='warn'] .till-top-dot { background: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.22); }
.till-top-sync[data-state='error'] .till-top-dot { background: #e11d48; box-shadow: 0 0 0 3px rgba(225, 29, 72, 0.2); }
.till-top-spin {
  width: 11px;
  height: 11px;
  margin-right: 6px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: till-top-spin 0.7s linear infinite;
}
@keyframes till-top-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .till-top .till-top-sync { transition: none; }
  .till-top-spin { animation-duration: 1.8s; }
}
@media print { .till-top { display: none; } }
</style>
