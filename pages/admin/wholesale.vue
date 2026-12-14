<template>
  <div class="p-6 max-w-6xl mx-auto space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2 text-sm" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          :data-test="`tab-${tab.id}`"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          class="px-4 py-2.5 rounded-xl border font-medium"
          :class="tabClass(tab)"
          @click="openTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <p v-if="desk.errorMsg.value" role="alert" class="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{{ desk.errorMsg.value }}</p>
    <p v-if="desk.statusMsg.value" role="status" class="p-3 rounded-lg bg-green-50 text-green-700 text-sm">{{ desk.statusMsg.value }}</p>

    <ShortageBanner
      v-if="activeTab === 'source' || activeTab === 'shortages'"
      :shortages="desk.shortages.value"
      :busy="desk.busy.value"
      :can-refund="canRefund"
      :show-empty="activeTab === 'shortages'"
      @reroute="reroute"
      @substitute="(s) => (pending = { kind: 'substitute', shortage: s })"
      @refund="(s) => (pending = { kind: 'refund', shortage: s })"
    />

    <ToSourceTab
      v-if="activeTab === 'source'"
      :groups="desk.groups.value"
      :pipeline="desk.pipeline.value"
      :busy="desk.busy.value"
      :can-refund="canRefund"
      @send="desk.sendGroup"
      @send-all="desk.sendAll"
      @hold-line="(line) => (pendingLine = { kind: 'hold', line })"
      @refund-line="(line) => (pendingLine = { kind: 'refund', line })"
    />
    <DeliveriesTab
      v-else-if="activeTab === 'deliveries'"
      :orders="desk.supplierOrders.value"
      :buyer-deliveries="desk.buyerDeliveries.value"
      :riders="desk.riders.value"
      :busy="desk.busy.value"
      @assign-rider="desk.assignRider"
      @picked-up="desk.markPickedUp"
      @delivered="desk.markDelivered"
      @assign-buyer-rider="desk.assignBuyerRider"
      @buyer-picked-up="desk.markBuyerPickedUp"
      @buyer-delivered="desk.markBuyerDelivered"
    />
    <MoneyTab v-else-if="activeTab === 'money'" :summary="desk.summary.value" />
    <ListedProductsTab
      v-else-if="activeTab === 'listed'"
      v-model:sort="desk.listingSort.value"
      v-model:search="desk.listingSearch.value"
      :listings="desk.listings.value"
      :total="desk.listingsTotal.value"
      @reload="desk.loadListings"
    />
    <PharmaciesTab
      v-else-if="activeTab === 'pharmacies'"
      v-model:markup="desk.markupPercent.value"
      v-model:pickup-lat="desk.pickupLat.value"
      v-model:pickup-lng="desk.pickupLng.value"
      v-model:pickup-address="desk.pickupAddress.value"
      v-model:options-open="desk.optionsOpen.value"
      :companies="desk.companies.value"
      :busy="desk.busy.value"
      @save="desk.saveSettings"
      @toggle="desk.toggleAccess"
    />

    <LineDialog :pending="pendingLine" :busy="desk.busy.value" @cancel="pendingLine = null" @confirm="resolveLine" />
    <ResolveDialog :pending="pending" :busy="desk.busy.value" @cancel="pending = null" @confirm="resolve" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DeliveriesTab from '~/components/admin/wholesale/DeliveriesTab.vue'
import LineDialog, { type PendingLine } from '~/components/admin/wholesale/LineDialog.vue'
import ListedProductsTab from '~/components/admin/wholesale/ListedProductsTab.vue'
import MoneyTab from '~/components/admin/wholesale/MoneyTab.vue'
import PharmaciesTab from '~/components/admin/wholesale/PharmaciesTab.vue'
import ResolveDialog, { type PendingResolution } from '~/components/admin/wholesale/ResolveDialog.vue'
import ShortageBanner from '~/components/admin/wholesale/ShortageBanner.vue'
import ToSourceTab from '~/components/admin/wholesale/ToSourceTab.vue'
import { useWholesaleDesk } from '~/composables/useWholesaleDesk'
import { useAdminStore } from '~/stores/admin'
import type { WholesaleLineResolution, WholesaleShortage, WholesaleShortageResolution, WholesaleSourcingLine } from '~/services/wholesale/wholesaleAdminService'

definePageMeta({
  requiredRole: 'order_processor',
  middleware: ['admin-auth'],
  layout: 'admin-layout',
})

type TabId = 'source' | 'shortages' | 'deliveries' | 'money' | 'listed' | 'pharmacies'

const desk = useWholesaleDesk()
const adminStore = useAdminStore()
// Refunds move money back to buyers, so the backend wants a manager; hide the button for everyone else.
const canRefund = computed(() => adminStore.hasRole('manager'))
const activeTab = ref<TabId>('source')
const pending = ref<PendingResolution | null>(null)
const pendingLine = ref<PendingLine | null>(null)

const tabs = computed(() => [
  { id: 'source' as const, label: `To source (${desk.groups.value.length})`, alert: false },
  { id: 'shortages' as const, label: `Shortages (${desk.shortages.value.length})`, alert: desk.shortages.value.length > 0 },
  { id: 'deliveries' as const, label: 'Deliveries', alert: false },
  { id: 'money' as const, label: 'Money', alert: false },
  { id: 'listed' as const, label: 'Listed products', alert: false },
  { id: 'pharmacies' as const, label: 'Pharmacies', alert: false },
])

const openTab = (id: TabId) => {
  activeTab.value = id
  if (id === 'listed') desk.loadListings()
}

const tabClass = (tab: { id: TabId; alert: boolean }) => {
  if (activeTab.value === tab.id) return 'bg-indigo-600 border-indigo-600 text-white'
  if (tab.alert) return 'bg-amber-50 border-amber-300 text-amber-900'
  return 'bg-white border-gray-300 text-gray-900 hover:bg-gray-50'
}

const reroute = (s: WholesaleShortage) => {
  if (s.reroute_option) desk.resolveShortage(s, { action: 'reroute', supplier_company_id: s.reroute_option.supplier_company_id })
}

const resolve = async (s: WholesaleShortage, resolution: WholesaleShortageResolution) => {
  await desk.resolveShortage(s, resolution)
  pending.value = null
}

const resolveLine = async (line: WholesaleSourcingLine, resolution: WholesaleLineResolution) => {
  await desk.resolveLine(line, resolution)
  pendingLine.value = null
}

onMounted(desk.loadAll)
</script>
