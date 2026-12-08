<script setup lang="ts">
// Mobile-only (Cloud Till): the quantity control as a pill. The quantity stays the page's text value, so
// decimals and units behave as on desktop; the page decides what a step does (`step` carries -1 or +1).
defineProps<{
  modelValue: string | number
  /** Read out for the whole control, e.g. "Quantity for Paracetamol". */
  label: string
  inputId?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; step: [by: number]; enter: [] }>()
</script>

<template>
  <div class="till-qty" role="group" :aria-label="label">
    <button type="button" class="till-qty-step" aria-label="Decrease quantity" :disabled="disabled" @click="emit('step', -1)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12" /></svg>
    </button>
    <input
      :id="inputId"
      class="till-qty-input"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      :value="modelValue"
      :disabled="disabled"
      :aria-label="label"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown.enter.prevent="emit('enter')"
    />
    <button type="button" class="till-qty-step" aria-label="Increase quantity" :disabled="disabled" @click="emit('step', 1)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
    </button>
  </div>
</template>

<style scoped>
.till-qty {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  color: #172033;
  background: #ffffff;
  border: 1px solid var(--pos-purple-edge, #c2aee1);
  box-shadow: 0 1px 2px rgba(23, 32, 51, 0.08), inset 0 0 0 1px rgba(23, 32, 51, 0.05);
}
/* Two classes + the scope attribute: outranks the page's global `button` / `input` rules (44px tall, bordered, padded). */
.till-qty .till-qty-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  min-height: 32px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--pos-purple-soft, #f4f0fa);
  color: var(--pos-purple, #7851b3);
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.12s ease-out, background-color 0.15s ease, opacity 0.15s ease;
}
.till-qty .till-qty-step svg { width: 16px; height: 16px; }
.till-qty .till-qty-step:active:not(:disabled) { transform: scale(0.9); background: var(--pos-purple-mid, #e6dcf5); }
.till-qty .till-qty-step:disabled { opacity: 0.4; cursor: not-allowed; }
.till-qty .till-qty-step:focus-visible { outline: 3px solid var(--pos-purple, #7851b3); outline-offset: 1px; }
.till-qty .till-qty-input {
  width: 3.4rem;
  min-width: 0;
  height: 32px;
  min-height: 32px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
  padding: 0;
}
.till-qty .till-qty-input:focus-visible { outline: 2px solid var(--pos-purple, #7851b3); outline-offset: 1px; }
.till-qty .till-qty-input:disabled { opacity: 0.6; }
@media (prefers-reduced-motion: reduce) { .till-qty .till-qty-step { transition: none; } }
</style>
