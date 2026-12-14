<template>
  <section class="space-y-4">
    <div class="bg-white rounded-2xl overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-gray-200">
        <h2 class="text-lg font-semibold text-gray-900">Ready to route</h2>
        <button
          data-test="send-all"
          type="button"
          class="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          :disabled="busy || !routable"
          @click="$emit('send-all')"
        >
          Send all to suggested suppliers
        </button>
      </div>
      <div class="overflow-x-auto">
        <div class="min-w-[760px]">
          <div class="grid grid-cols-[minmax(0,1.4fr)_90px_120px_minmax(0,1.3fr)_110px] gap-3 px-5 py-2.5 text-xs uppercase tracking-wide text-gray-600">
            <span>Product</span><span>Units</span><span>Buyers</span><span>Suggested supplier</span><span></span>
          </div>
          <p v-if="!groups.length" class="px-5 py-6 text-sm text-gray-600 border-t border-gray-100">Nothing to source. New paid orders appear here.</p>
          <div v-for="g in groups" :key="g.product_key" class="border-t border-gray-100">
            <div class="grid grid-cols-[minmax(0,1.4fr)_90px_120px_minmax(0,1.3fr)_110px] gap-3 px-5 py-3 items-center">
              <div>
                <div class="font-semibold text-[15px] text-gray-900">{{ g.name }}</div>
                <div class="text-[13px] text-gray-600">{{ g.pack }}</div>
              </div>
              <div class="text-[15px]">{{ g.units }}</div>
              <div class="text-sm text-gray-700">{{ plural(g.buyer_count, 'pharmacy', 'pharmacies') }}</div>
              <div>
                <template v-if="g.suggested_supplier">
                  <div class="text-sm font-medium">{{ g.suggested_supplier.name }}</div>
                  <div class="text-xs text-gray-600">{{ suggestionWhy(g) }}</div>
                  <div
                    v-if="g.supplier_cost_pesewas != null"
                    class="text-xs"
                    :class="isLoss(g) ? 'text-red-700 font-medium' : 'text-gray-600'"
                  >
                    {{ costVsPrice(g.supplier_cost_pesewas, g.buyer_price_pesewas) }}
                  </div>
                  <div v-if="isLoss(g)" :data-test="`loss-warning-${g.product_key}`" class="text-xs text-red-700">
                    Negative margin. MedsGH pays more than the buyer paid.
                  </div>
                </template>
                <template v-else>
                  <div class="text-sm font-medium">No supplier in stock</div>
                  <div class="text-xs text-gray-600">Hold or refund each line below</div>
                </template>
              </div>
              <button
                :data-test="`send-${g.product_key}`"
                type="button"
                class="h-10 rounded-xl border border-indigo-600 bg-white text-indigo-700 text-sm font-medium hover:bg-indigo-50 disabled:opacity-40 disabled:border-gray-300 disabled:text-gray-500"
                :disabled="busy || !g.suggested_supplier || g.held_line_ids.length >= g.line_ids.length"
                @click="$emit('send', g)"
              >
                Send
              </button>
            </div>
            <ul class="px-5 pb-3 space-y-1">
              <li v-for="l in g.lines" :key="l.line_id" class="flex flex-wrap items-center justify-between gap-2 text-[13px] text-gray-700">
                <span>
                  {{ l.buyer_name }} · {{ l.quantity }} × {{ cedis(l.unit_price_pesewas) }}
                  <span v-if="l.held" class="ml-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 text-xs">On hold<template v-if="l.hold_reason">: {{ l.hold_reason }}</template></span>
                </span>
                <span class="flex gap-2">
                  <button
                    v-if="!l.held"
                    :data-test="`line-hold-${l.line_id}`"
                    type="button"
                    class="px-3 py-1 rounded-lg border border-gray-300 bg-white text-xs hover:bg-gray-50 disabled:opacity-50"
                    :disabled="busy"
                    @click="$emit('hold-line', l)"
                  >
                    Hold
                  </button>
                  <button
                    v-if="canRefund"
                    :data-test="`line-refund-${l.line_id}`"
                    type="button"
                    class="px-3 py-1 rounded-lg border border-gray-300 bg-white text-xs hover:bg-gray-50 disabled:opacity-50"
                    :disabled="busy"
                    @click="$emit('refund-line', l)"
                  >
                    Refund {{ cedis(l.unit_price_pesewas * l.quantity) }}
                  </button>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">Waiting on suppliers</div>
        <div class="text-xl font-semibold">
          {{ plural(pipeline.waitingOnSuppliers.count, 'order') }}<template v-if="pipeline.waitingOnSuppliers.oldest"> · oldest {{ pipeline.waitingOnSuppliers.oldest }}</template>
        </div>
      </div>
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">Waiting for rider</div>
        <div class="text-xl font-semibold">{{ plural(pipeline.waitingForRider, 'pickup') }}</div>
      </div>
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">Out for delivery</div>
        <div class="text-xl font-semibold">{{ plural(pipeline.outForDelivery, 'order') }}</div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { WholesaleSourcingGroup, WholesaleSourcingLine } from '~/services/wholesale/wholesaleAdminService'
import { cedis, costVsPrice, plural, suggestionWhy, unitMargin, type PipelineSummary } from '~/utils/wholesaleDesk'

const props = defineProps<{ groups: WholesaleSourcingGroup[]; pipeline: PipelineSummary; busy?: boolean; canRefund?: boolean }>()
defineEmits<{ send: [WholesaleSourcingGroup]; 'send-all': []; 'hold-line': [WholesaleSourcingLine]; 'refund-line': [WholesaleSourcingLine] }>()

const isLoss = (g: WholesaleSourcingGroup) => g.supplier_cost_pesewas != null && unitMargin(g.buyer_price_pesewas, g.supplier_cost_pesewas) < 0

const routable = computed(() => props.groups.some((g) => g.suggested_supplier))
</script>
