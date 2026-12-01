<script setup lang="ts">
// Mobile-only (Cloud Till): the quantity control as a glass pill. The quantity stays the page's text value, so
// decimals and units behave as on desktop; the page decides what a step does (`step` carries -1 or +1).
import { Button, Glass } from 'glisse-vue'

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
  <div class="till-qty" data-theme="light" role="group" :aria-label="label">
    <Glass class="till-qty-glass">
      <Button size="sm" aria-label="Decrease quantity" :disabled="disabled" @click="emit('step', -1)">
        <template #icon>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12" /></svg>
        </template>
      </Button>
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
      <Button size="sm" aria-label="Increase quantity" :disabled="disabled" @click="emit('step', 1)">
        <template #icon>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 6v12M6 12h12" /></svg>
        </template>
      </Button>
    </Glass>
  </div>
</template>

<style scoped>
.till-qty { display: inline-flex; --lg-fill: #54205f; color: #172033; }
.till-qty-glass { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 999px; }
.till-qty-input {
  width: 3.4rem;
  min-width: 0;
  height: 32px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
  padding: 0;
}
.till-qty-input:focus-visible { outline: 2px solid #54205f; outline-offset: 1px; border-radius: 8px; }
.till-qty-input:disabled { opacity: 0.6; }
</style>
