<template>
  <div class="space-y-4">
    <section class="bg-white rounded-2xl p-5 space-y-3">
      <h2 class="text-lg font-semibold">Pricing</h2>
      <div class="flex flex-wrap items-end gap-4">
        <label class="text-sm text-gray-700">
          MedsGH markup (%)
          <input v-model="markup" data-test="markup-input" type="text" inputmode="decimal" class="mt-1 block border rounded-lg px-3 py-2 text-sm w-32" />
        </label>
        <label class="text-sm text-gray-700">
          Delivery fee (₵)
          <input v-model="fee" data-test="delivery-fee-input" type="text" inputmode="decimal" class="mt-1 block border rounded-lg px-3 py-2 text-sm w-32" />
        </label>
        <button
          data-test="save-markup"
          type="button"
          class="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          :disabled="busy"
          @click="$emit('save')"
        >
          Save
        </button>
      </div>
      <p class="text-xs text-gray-600">Preview: a supplier cost of {{ formatGhs(100) }} becomes {{ formatGhs(preview) }} for the buyer. The delivery fee is its own line at checkout.</p>
    </section>

    <section class="bg-white rounded-2xl p-5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-lg font-semibold">Pharmacy access</h2>
          <p class="text-xs text-gray-600">Choose which pharmacies can supply (Supplier) or buy (Buyer) on wholesale.</p>
        </div>
        <input v-model.trim="search" data-test="company-search-input" type="search" placeholder="Search pharmacies…" aria-label="Search pharmacies" class="border rounded-lg px-3 py-2 text-sm w-64" />
      </div>
      <table class="w-full text-sm text-left">
        <thead>
          <tr class="border-b text-gray-600"><th class="py-2">Pharmacy</th><th class="py-2">Supplier</th><th class="py-2">Buyer</th></tr>
        </thead>
        <tbody>
          <tr v-for="c in filtered" :key="c.company_id" class="border-b last:border-0">
            <td class="py-2 font-medium">{{ c.name }}</td>
            <td class="py-2">
              <button :data-test="`toggle-supplier-${c.company_id}`" type="button" :aria-pressed="c.supplier_enabled" class="px-3 py-1 rounded-full text-xs font-medium" :class="c.supplier_enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'" :disabled="busy" @click="$emit('toggle', c, 'supplier_enabled')">
                {{ c.supplier_enabled ? 'Enabled' : 'Off' }}
              </button>
            </td>
            <td class="py-2">
              <button :data-test="`toggle-buyer-${c.company_id}`" type="button" :aria-pressed="c.buyer_enabled" class="px-3 py-1 rounded-full text-xs font-medium" :class="c.buyer_enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'" :disabled="busy" @click="$emit('toggle', c, 'buyer_enabled')">
                {{ c.buyer_enabled ? 'Enabled' : 'Off' }}
              </button>
            </td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="3" class="py-4 text-gray-600">No pharmacies match.</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatGhs } from '~/utils/money'
import type { WholesaleCompanyAccess } from '~/services/wholesale/wholesaleAdminService'

const props = defineProps<{ companies: WholesaleCompanyAccess[]; busy?: boolean }>()
defineEmits<{ save: []; toggle: [WholesaleCompanyAccess, 'supplier_enabled' | 'buyer_enabled'] }>()

const markup = defineModel<string>('markup', { default: '' })
const fee = defineModel<string>('fee', { default: '' })
const search = ref('')

const filtered = computed(() => {
  const q = search.value.toLowerCase()
  return q ? props.companies.filter((c) => (c.name || '').toLowerCase().includes(q) || String(c.company_id).includes(q)) : props.companies
})
const preview = computed(() => {
  const pct = Number(markup.value)
  return Number.isFinite(pct) && pct >= 0 ? Math.round(100 * (1 + pct / 100) * 100) / 100 : 100
})
</script>
