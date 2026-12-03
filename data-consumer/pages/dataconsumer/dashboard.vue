<template>
  <div class="space-y-7">
    <div>
      <h1 class="text-3xl font-bold tracking-tight text-slate-900 m-0">Welcome, {{ adminName }}</h1>
      <p class="mt-1.5 text-sm text-slate-600">
        Access quarterly pharmacy analytics, request datasets, and download fulfilled files.
      </p>
    </div>

    <Glass
      v-if="readyCount > 0"
      class="dc-info-card"
      variant="regular"
      tint="rgba(16, 185, 129, 0.12)"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 class="text-base font-semibold text-emerald-900 m-0">
            {{ readyCount }} {{ readyCount === 1 ? 'dataset is' : 'datasets are' }} ready to download
          </h2>
          <p class="mt-1 text-sm text-emerald-800 m-0">
            Your requested data has been prepared and uploaded for you.
          </p>
        </div>
        <Button variant="filled" @click="navigateTo('/dataconsumer/requests')">
          View &amp; Download
        </Button>
      </div>
    </Glass>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
      <NuxtLink to="/dataconsumer/sales-reports" class="no-underline text-inherit block">
        <Glass class="dc-portal-card" variant="regular" interactive>
          <div class="flex items-center gap-4">
            <div class="dc-icon-tile dc-icon-indigo">
              <ChartBarIcon class="w-6 h-6" />
            </div>
            <div class="min-w-0 flex-1">
              <h2 class="text-base font-semibold text-slate-900 m-0">Sales Reports</h2>
              <p class="mt-1 text-sm text-slate-600 m-0">
                View quarterly sales volume, date ranges, and export CSV summaries.
              </p>
            </div>
            <div class="dc-arrow-pill">
              <ArrowRightIcon class="w-4 h-4" />
            </div>
          </div>
        </Glass>
      </NuxtLink>

      <NuxtLink to="/dataconsumer/purchase-reports" class="no-underline text-inherit block">
        <Glass class="dc-portal-card" variant="regular" interactive>
          <div class="flex items-center gap-4">
            <div class="dc-icon-tile dc-icon-emerald">
              <DocumentChartBarIcon class="w-6 h-6" />
            </div>
            <div class="min-w-0 flex-1">
              <h2 class="text-base font-semibold text-slate-900 m-0">Purchase Reports</h2>
              <p class="mt-1 text-sm text-slate-600 m-0">
                View quarterly purchase analytics across pharmacies (coming soon).
              </p>
            </div>
            <div class="dc-arrow-pill">
              <ArrowRightIcon class="w-4 h-4" />
            </div>
          </div>
        </Glass>
      </NuxtLink>
    </div>

    <Glass class="dc-info-card" variant="regular" tint="rgba(91, 75, 216, 0.08)">
      <div class="flex items-start gap-3.5">
        <InformationCircleIcon class="w-6 h-6 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <h3 class="text-sm font-semibold text-slate-900 m-0">About Your Portal</h3>
          <p class="mt-1.5 text-sm leading-6 text-slate-600 m-0">
            As a Data Consumer, you have read-only access to pharmaceutical sales and purchase analytics.
            Filter by year and date field, export selected pharmacies to CSV, or share report requests via WhatsApp.
          </p>
        </div>
      </div>
    </Glass>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  ArrowRightIcon,
  ChartBarIcon,
  DocumentChartBarIcon,
  InformationCircleIcon,
} from '@heroicons/vue/24/outline';
import { Button, Glass } from 'glisse-vue';
import { useDataConsumerStore } from '~/stores/dataConsumer';
import { createDataRequestsService } from '~/services/dataRequests';

definePageMeta({
  layout: 'dataconsumer',
  middleware: 'data-consumer-auth',
});

const store = useDataConsumerStore();
const requestsService = createDataRequestsService(useApi());
const readyCount = ref(0);

const adminName = computed<string>(() => {
  const user = store.getAdmin;
  return user?.fname || user?.username || 'User';
});

onMounted(async () => {
  try {
    const res = await requestsService.listRequests();
    if (Array.isArray(res.data)) {
      readyCount.value = res.data.filter((r) => r.status === 'ready').length;
    }
  } catch {
    // non-fatal
  }
});
</script>

<style scoped>
.dc-portal-card {
  border-radius: 22px;
  padding: 22px 24px;
  cursor: pointer;
}

.dc-info-card {
  border-radius: 20px;
  padding: 20px 22px;
}

.dc-icon-tile {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.dc-icon-indigo {
  background: rgba(91, 75, 216, 0.14);
  color: #4f3cc9;
}

.dc-icon-emerald {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.dc-arrow-pill {
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  background: rgba(15, 23, 42, 0.06);
  color: #4f3cc9;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
</style>
