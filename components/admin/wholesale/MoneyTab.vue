<template>
  <section class="space-y-4">
    <div v-if="summary" class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">GMV</div>
        <div class="text-xl font-semibold">{{ cedis(summary.gmv_pesewas) }}</div>
      </div>
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">Owed to suppliers</div>
        <div class="text-xl font-semibold text-amber-700">{{ cedis(summary.supplier_payout_pesewas) }}</div>
      </div>
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">Margin</div>
        <div class="text-xl font-semibold text-green-700">{{ cedis(summary.estimated_margin_pesewas) }}</div>
      </div>
      <div class="bg-white rounded-2xl px-4 py-3.5">
        <div class="text-[13px] text-gray-600">Refunds</div>
        <div class="text-xl font-semibold text-red-700">{{ cedis(summary.refunded_pesewas) }}</div>
      </div>
    </div>
    <p v-else class="bg-white rounded-2xl p-6 text-sm text-gray-600">Money summary is not available yet.</p>

    <div v-if="summary?.refund_history.length" class="bg-white rounded-2xl overflow-hidden">
      <h2 class="px-5 py-3.5 text-lg font-semibold border-b border-gray-200">Refund history</h2>
      <ul>
        <li v-for="r in summary.refund_history" :key="r.id" class="flex flex-wrap justify-between gap-2 px-5 py-3 border-t border-gray-100 first:border-t-0 text-sm">
          <span><span class="font-medium">{{ r.buyer_name }}</span><span v-if="r.reason" class="text-gray-600"> · {{ r.reason }}</span></span>
          <span class="font-medium">{{ cedis(r.amount_pesewas) }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { WholesaleAdminSummary } from '~/services/wholesale/wholesaleAdminService'
import { cedis } from '~/utils/wholesaleDesk'

defineProps<{ summary: WholesaleAdminSummary | null }>()
</script>
