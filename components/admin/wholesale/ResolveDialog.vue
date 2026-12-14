<template>
  <div v-if="pending" data-test="resolve-dialog" role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
    <div class="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl">
      <template v-if="pending.kind === 'refund'">
        <h2 class="text-lg font-semibold text-gray-900">Refund {{ cedis(pending.shortage.refund_amount_pesewas) }} to {{ pending.shortage.buyer_name }}?</h2>
        <p class="text-sm text-gray-600">
          {{ pending.shortage.short_qty }} × {{ pending.shortage.product_name }} on order {{ pending.shortage.order_ref }}.
          The money goes back to the buyer through Paystack. This cannot be undone.
        </p>
      </template>
      <template v-else>
        <h2 class="text-lg font-semibold text-gray-900">Offer a substitute for {{ pending.shortage.product_name }}</h2>
        <p class="text-sm text-gray-600">{{ pending.shortage.buyer_name }} is told about the substitute by SMS or email. They do not need to approve it.</p>
        <label class="block text-sm text-gray-700">
          Substitute product
          <select
            v-if="pending.shortage.substitutes?.length"
            v-model="substituteKey"
            data-test="substitute-select"
            class="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
          >
            <option value="" disabled>Choose a product</option>
            <option v-for="p in pending.shortage.substitutes" :key="p.product_key" :value="p.product_key">
              {{ p.name }} · cost {{ cedis(p.supplier_cost_pesewas) }} · price {{ cedis(p.buyer_price_pesewas) }}
            </option>
          </select>
          <input
            v-else
            v-model.trim="substituteKey"
            data-test="substitute-select"
            type="text"
            placeholder="Product key"
            class="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
          />
        </label>
        <p v-if="chosen && chosen.supplier_cost_pesewas > chosen.buyer_price_pesewas" data-test="substitute-loss-warning" class="text-sm text-red-700 bg-red-50 rounded-lg p-2">
          Negative margin: this substitute costs {{ cedis(chosen.supplier_cost_pesewas) }} a unit and the buyer paid {{ cedis(chosen.buyer_price_pesewas) }}. MedsGH absorbs {{ cedis(chosen.supplier_cost_pesewas - chosen.buyer_price_pesewas) }} a unit.
        </p>
      </template>
      <div class="flex justify-end gap-2">
        <button data-test="cancel-resolve-btn" type="button" class="px-4 py-2 rounded-xl border border-gray-300 text-sm" :disabled="busy" @click="$emit('cancel')">
          Cancel
        </button>
        <button
          data-test="confirm-resolve-btn"
          type="button"
          class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
          :disabled="busy || (pending.kind === 'substitute' && !substituteKey)"
          @click="confirm"
        >
          {{ pending.kind === 'refund' ? `Refund ${cedis(pending.shortage.refund_amount_pesewas)}` : 'Offer substitute' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { WholesaleShortage, WholesaleShortageResolution } from '~/services/wholesale/wholesaleAdminService'
import { cedis } from '~/utils/wholesaleDesk'

export interface PendingResolution { kind: 'refund' | 'substitute'; shortage: WholesaleShortage }

const props = defineProps<{ pending: PendingResolution | null; busy?: boolean }>()
const emit = defineEmits<{ confirm: [WholesaleShortage, WholesaleShortageResolution]; cancel: [] }>()

const substituteKey = ref('')
const chosen = computed(() => props.pending?.shortage.substitutes?.find((p) => p.product_key === substituteKey.value))
watch(() => props.pending, () => { substituteKey.value = '' })

const confirm = () => {
  if (!props.pending) return
  emit('confirm', props.pending.shortage, props.pending.kind === 'refund'
    ? { action: 'refund' }
    : { action: 'substitute', substitute_product_key: substituteKey.value })
}
</script>
