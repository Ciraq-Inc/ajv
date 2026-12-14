<template>
  <div v-if="pending" data-test="line-dialog" role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
    <div class="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl">
      <template v-if="pending.kind === 'refund'">
        <h2 class="text-lg font-semibold text-gray-900">Refund {{ cedis(amount) }} to {{ pending.line.buyer_name }}?</h2>
        <p class="text-sm text-gray-600">
          {{ pending.line.quantity }} × {{ cedis(pending.line.unit_price_pesewas) }} for a line no supplier can fill.
          The money goes back to the buyer through Paystack. This cannot be undone.
        </p>
      </template>
      <template v-else>
        <h2 class="text-lg font-semibold text-gray-900">Put this line on hold?</h2>
        <p class="text-sm text-gray-600">{{ pending.line.buyer_name }}'s {{ pending.line.quantity }} units stay paid and reserved. The buyer sees no change. Sending the line to a supplier later releases the hold.</p>
        <label class="block text-sm text-gray-700">
          Reason (optional)
          <input v-model.trim="reason" data-test="hold-reason-input" type="text" maxlength="255" class="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
        </label>
      </template>
      <div class="flex justify-end gap-2">
        <button data-test="cancel-line-btn" type="button" class="px-4 py-2 rounded-xl border border-gray-300 text-sm" :disabled="busy" @click="$emit('cancel')">Cancel</button>
        <button data-test="confirm-line-btn" type="button" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50" :disabled="busy" @click="confirm">
          {{ pending.kind === 'refund' ? `Refund ${cedis(amount)}` : 'Put on hold' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { WholesaleLineResolution, WholesaleSourcingLine } from '~/services/wholesale/wholesaleAdminService'
import { cedis } from '~/utils/wholesaleDesk'

export interface PendingLine { kind: 'refund' | 'hold'; line: WholesaleSourcingLine }

const props = defineProps<{ pending: PendingLine | null; busy?: boolean }>()
const emit = defineEmits<{ confirm: [WholesaleSourcingLine, WholesaleLineResolution]; cancel: [] }>()

const reason = ref('')
watch(() => props.pending, () => { reason.value = '' })
const amount = computed(() => (props.pending ? props.pending.line.unit_price_pesewas * props.pending.line.quantity : 0))

const confirm = () => {
  if (!props.pending) return
  const { kind, line } = props.pending
  emit('confirm', line, kind === 'refund' ? { action: 'refund' } : reason.value ? { action: 'hold', reason: reason.value } : { action: 'hold' })
}
</script>
