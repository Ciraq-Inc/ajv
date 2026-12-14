<template>
  <section class="bg-white rounded-2xl p-5 space-y-3">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">Listed products</h2>
        <p class="text-xs text-gray-600">{{ total }} listed across all pharmacies.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <label class="text-sm text-gray-700">Sort by
          <select v-model="sort" data-test="listed-sort" class="ml-1 border rounded-lg px-2 py-2 text-sm" @change="$emit('reload')">
            <option value="pharmacy">Pharmacy</option>
            <option value="product">Product</option>
            <option value="newest">Newest</option>
          </select>
        </label>
        <form data-test="listed-search-form" class="flex gap-2" @submit.prevent="$emit('reload')">
          <input v-model.trim="search" data-test="listed-search" type="search" placeholder="Search product or pharmacy…" aria-label="Search listed products" class="border rounded-lg px-3 py-2 text-sm w-64" />
          <button type="submit" class="px-4 py-2 rounded-lg border text-sm">Search</button>
        </form>
      </div>
    </div>
    <table class="w-full text-sm text-left">
      <thead>
        <tr class="border-b text-gray-600"><th class="py-2">Pharmacy</th><th class="py-2">Product</th><th class="py-2">Pack</th><th class="py-2 text-right">Price</th><th class="py-2 text-right">Qty</th><th class="py-2">Expiry</th><th class="py-2">Status</th></tr>
      </thead>
      <tbody>
        <tr v-for="l in listings" :key="l.id" class="border-b last:border-0">
          <td class="py-2 font-medium">{{ l.company_name }}</td>
          <td class="py-2">{{ l.brand_name || l.product_description }}</td>
          <td class="py-2">{{ l.pack || '—' }}</td>
          <td class="py-2 text-right">{{ formatGhs(l.cost_pesewas / 100) }}</td>
          <td class="py-2 text-right">{{ l.quantity }}</td>
          <td class="py-2">{{ l.expiry_date ? String(l.expiry_date).slice(0, 10) : '—' }}</td>
          <td class="py-2"><span class="px-2 py-0.5 rounded-full text-xs" :class="l.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'">{{ l.status === 'active' ? 'Active' : 'Paused' }}</span></td>
        </tr>
        <tr v-if="!listings.length"><td colspan="7" class="py-4 text-gray-600">No listed products.</td></tr>
      </tbody>
    </table>
  </section>
</template>

<script setup lang="ts">
import { formatGhs } from '~/utils/money'
import type { WholesaleAdminListing } from '~/services/wholesale/wholesaleAdminService'

defineProps<{ listings: WholesaleAdminListing[]; total: number }>()
defineEmits<{ reload: [] }>()
const sort = defineModel<'pharmacy' | 'product' | 'newest'>('sort', { default: 'pharmacy' })
const search = defineModel<string>('search', { default: '' })
</script>
