<template>
  <section class="bg-white rounded-2xl overflow-hidden">
    <div class="px-5 py-3.5 border-b border-gray-200">
      <h2 class="text-lg font-semibold text-gray-900">Supplier orders</h2>
      <p class="text-sm text-gray-600">Assign a rider once a supplier has packed, then mark pickup and delivery.</p>
    </div>
    <p v-if="!orders.length" class="px-5 py-6 text-sm text-gray-600">No supplier orders yet.</p>
    <ul>
      <li v-for="o in orders" :key="o.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-gray-100 first:border-t-0">
        <div class="min-w-0">
          <div class="font-semibold text-[15px] text-gray-900">{{ o.ref || o.id }} · {{ o.supplier_name }} to {{ o.buyer_name }}</div>
          <div class="text-[13px] text-gray-600">
            {{ supplierOrderStatusLabel(o.status) }}· {{ plural(o.item_count, 'item') }}<template v-if="o.rider_name"> · Rider {{ o.rider_name }}</template><template v-if="o.pickup_code"> · <strong :data-test="`pickup-code-${o.id}`">Pickup code {{ o.pickup_code }}</strong></template>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <p
            v-if="(o.status === 'confirmed' || o.status === 'packed') && !o.driver_id && !riders.length"
            data-test="no-riders"
            class="text-sm text-amber-700 max-w-xs"
          >
            No verified riders. Verify one under Ind. Riders, then reload.
          </p>
          <template v-else-if="(o.status === 'confirmed' || o.status === 'packed') && !o.driver_id">
            <select
              v-model="riderIds[o.id]"
              :data-test="`rider-select-${o.id}`"
              aria-label="Rider"
              class="w-44 border rounded-lg px-3 py-2 text-sm"
            >
              <option value="" disabled>Choose a rider</option>
              <option v-for="r in riders" :key="r.id" :value="String(r.id)">{{ r.name }}</option>
            </select>
            <button
              :data-test="`assign-rider-${o.id}`"
              type="button"
              class="h-10 px-4 rounded-xl border border-indigo-600 text-indigo-700 text-sm font-medium hover:bg-indigo-50 disabled:opacity-40"
              :disabled="busy || !riderIds[o.id]"
              @click="$emit('assign-rider', o, Number(riderIds[o.id]))"
            >
              Assign rider
            </button>
          </template>
          <button
            v-else-if="o.status === 'packed' && o.driver_id"
            :data-test="`picked-up-${o.id}`"
            type="button"
            class="h-10 px-4 rounded-xl border border-indigo-600 text-indigo-700 text-sm font-medium hover:bg-indigo-50 disabled:opacity-40"
            :disabled="busy"
            @click="$emit('picked-up', o)"
          >
            Picked up
          </button>
          <button
            v-else-if="o.status === 'picked_up'"
            :data-test="`delivered-${o.id}`"
            type="button"
            class="h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-40"
            :disabled="busy"
            @click="$emit('delivered', o)"
          >
            Delivered
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import type { WholesaleRider, WholesaleSupplierOrder } from '~/services/wholesale/wholesaleAdminService'
import { plural, supplierOrderStatusLabel } from '~/utils/wholesaleDesk'

defineProps<{ orders: WholesaleSupplierOrder[]; riders: WholesaleRider[]; busy?: boolean }>()
defineEmits<{ 'assign-rider': [WholesaleSupplierOrder, number]; 'picked-up': [WholesaleSupplierOrder]; delivered: [WholesaleSupplierOrder] }>()

const riderIds = reactive<Record<string, string>>({})
</script>
