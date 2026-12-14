<template>
  <section v-if="shortages.length" class="space-y-3" data-test="shortage-banner">
    <div
      v-for="s in shortages"
      :key="s.line_id"
      class="bg-amber-50 border border-amber-300 rounded-2xl px-5 py-4 space-y-3"
    >
      <div>
        <div class="font-semibold text-base text-amber-900">Shortage · {{ s.product_name }}, {{ s.short_qty }} short</div>
        <div class="text-sm text-amber-900">
          Supplier sent {{ s.supplied_qty }} of {{ s.ordered_qty }} for order {{ s.order_ref }} ({{ s.buyer_name }}). The buyer has already paid.
        </div>
      </div>
      <p v-if="s.reroute_option" class="text-xs" :class="rerouteLoss(s) ? 'text-red-700 font-medium' : 'text-amber-900'">
        {{ s.reroute_option.supplier_name }}: Cost {{ cedis(s.reroute_option.supplier_cost_pesewas) }} · buyer price {{ cedis(s.reroute_option.buyer_price_pesewas) }}
        <span v-if="rerouteLoss(s)" :data-test="`reroute-loss-${s.line_id}`">· loses {{ cedis(s.reroute_option.supplier_cost_pesewas - s.reroute_option.buyer_price_pesewas) }} a unit</span>
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          v-if="s.reroute_option"
          :data-test="`reroute-${s.line_id}`"
          type="button"
          class="px-3.5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          :disabled="busy"
          @click="$emit('reroute', s)"
        >
          Send to {{ s.reroute_option.supplier_name }} (has {{ s.reroute_option.available_quantity }})
        </button>
        <button
          :data-test="`substitute-${s.line_id}`"
          type="button"
          class="px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm hover:bg-gray-50 disabled:opacity-50"
          :disabled="busy"
          @click="$emit('substitute', s)"
        >
          Offer a substitute
        </button>
        <button
          v-if="canRefund"
          :data-test="`refund-${s.line_id}`"
          type="button"
          class="px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm hover:bg-gray-50 disabled:opacity-50"
          :disabled="busy"
          @click="$emit('refund', s)"
        >
          Refund {{ cedis(s.refund_amount_pesewas) }} to buyer
        </button>
      </div>
    </div>
  </section>
  <p v-else-if="showEmpty" class="bg-white rounded-2xl p-6 text-sm text-gray-600">No shortages. Every paid item has a supplier.</p>
</template>

<script setup lang="ts">
import type { WholesaleShortage } from '~/services/wholesale/wholesaleAdminService'
import { cedis } from '~/utils/wholesaleDesk'

defineProps<{ shortages: WholesaleShortage[]; busy?: boolean; showEmpty?: boolean; canRefund?: boolean }>()

const rerouteLoss = (s: WholesaleShortage) =>
  !!s.reroute_option && s.reroute_option.supplier_cost_pesewas > s.reroute_option.buyer_price_pesewas
defineEmits<{ reroute: [WholesaleShortage]; substitute: [WholesaleShortage]; refund: [WholesaleShortage] }>()
</script>
