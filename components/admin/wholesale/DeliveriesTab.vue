<template>
  <section class="bg-white rounded-2xl overflow-hidden">
    <div class="px-5 py-3.5 border-b border-gray-200">
      <h2 class="text-lg font-semibold text-gray-900">Supplier orders</h2>
      <p class="text-sm text-gray-600">Assign a rider once a supplier has packed, then mark pickup. When the goods reach MedsGH, mark them received. If the supplier brings them, use Supplier brought it.</p>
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
            <button
              v-if="o.status === 'packed'"
              :data-test="`delivered-${o.id}`"
              type="button"
              class="h-10 px-4 rounded-xl border border-gray-300 text-gray-800 text-sm font-medium hover:bg-gray-50 disabled:opacity-40"
              :disabled="busy"
              @click="$emit('delivered', o)"
            >
              Supplier brought it
            </button>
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
            Received at MedsGH
          </button>
        </div>
      </li>
    </ul>

    <div class="px-5 py-3.5 border-t border-gray-200">
      <h2 class="text-lg font-semibold text-gray-900">Deliveries to buyers</h2>
      <p class="text-sm text-gray-600">Orders with every item at MedsGH. Assign a rider, then mark pickup and delivery.</p>
    </div>
    <p v-if="!buyerDeliveries.length" class="px-5 py-6 text-sm text-gray-600">Nothing waiting to go out.</p>
    <ul>
      <li v-for="d in buyerDeliveries" :key="d.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-gray-100">
        <div class="min-w-0">
          <div class="font-semibold text-[15px] text-gray-900">{{ d.ref }} · {{ d.buyer_name }}</div>
          <div class="text-[13px] text-gray-600">
            {{ d.status === 'out_for_delivery' ? 'On the way' : 'Ready to go out' }} · {{ plural(d.item_count, 'item') }}<template v-if="d.rider_name"> · Rider {{ d.rider_name }}</template>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <template v-if="d.status === 'ready_for_pickup' && !d.driver_id">
            <select v-model="riderIds[d.id]" :data-test="`order-rider-select-${d.id}`" aria-label="Rider" class="w-44 border rounded-lg px-3 py-2 text-sm">
              <option value="" disabled>Choose a rider</option>
              <option v-for="r in riders" :key="r.id" :value="String(r.id)">{{ r.name }}</option>
            </select>
            <button :data-test="`order-assign-rider-${d.id}`" type="button" class="h-10 px-4 rounded-xl border border-indigo-600 text-indigo-700 text-sm font-medium hover:bg-indigo-50 disabled:opacity-40" :disabled="busy || !riderIds[d.id]" @click="$emit('assign-buyer-rider', d, Number(riderIds[d.id]))">Assign rider</button>
          </template>
          <button v-else-if="d.status === 'ready_for_pickup'" :data-test="`order-picked-up-${d.id}`" type="button" class="h-10 px-4 rounded-xl border border-indigo-600 text-indigo-700 text-sm font-medium hover:bg-indigo-50 disabled:opacity-40" :disabled="busy" @click="$emit('buyer-picked-up', d)">Picked up from MedsGH</button>
          <button v-else-if="d.status === 'out_for_delivery'" :data-test="`order-delivered-${d.id}`" type="button" class="h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-40" :disabled="busy" @click="$emit('buyer-delivered', d)">Delivered</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import type { WholesaleBuyerDelivery, WholesaleRider, WholesaleSupplierOrder } from '~/services/wholesale/wholesaleAdminService'
import { plural, supplierOrderStatusLabel } from '~/utils/wholesaleDesk'

defineProps<{ orders: WholesaleSupplierOrder[]; buyerDeliveries: WholesaleBuyerDelivery[]; riders: WholesaleRider[]; busy?: boolean }>()
defineEmits<{
  'assign-rider': [WholesaleSupplierOrder, number]; 'picked-up': [WholesaleSupplierOrder]; delivered: [WholesaleSupplierOrder]
  'assign-buyer-rider': [WholesaleBuyerDelivery, number]; 'buyer-picked-up': [WholesaleBuyerDelivery]; 'buyer-delivered': [WholesaleBuyerDelivery]
}>()

const riderIds = reactive<Record<string, string>>({})
</script>
