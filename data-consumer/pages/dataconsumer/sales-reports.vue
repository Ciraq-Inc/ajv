<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">Sales Reports</h1>
      <p class="mt-1 text-sm text-slate-600">View and export quarterly sales analytics</p>
    </div>

    <!-- Glass Filter Bar -->
    <Glass class="dc-filter-bar" variant="regular">
      <div class="flex flex-col lg:flex-row lg:items-end gap-3">
        <div class="grid grid-cols-2 lg:grid-cols-3 gap-2.5 flex-1">
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1 uppercase tracking-wide">Year</label>
            <Select
              v-model="quarterlyFilters.year"
              :items="yearItems"
              size="sm"
              class="w-full"
              @update:model-value="fetchQuarterlyData(false)"
            />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1 uppercase tracking-wide">Date Field</label>
            <Select
              v-model="quarterlyFilters.date_field"
              :items="dateFieldItems"
              size="sm"
              class="w-full"
              @update:model-value="fetchQuarterlyData(false)"
            />
          </div>

          <div class="col-span-2 lg:col-span-1">
            <label class="block text-[11px] font-semibold text-slate-600 mb-1 uppercase tracking-wide">Filter Pharmacy</label>
            <SearchField
              v-model="pharmacySearch"
              placeholder="Search ID…"
              size="sm"
              class="w-full"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <Button
            size="sm"
            :loading="quarterlyLoading"
            :disabled="quarterlyLoading"
            @click="fetchQuarterlyData(true)"
          >
            {{ quarterlyLoading ? 'Loading…' : 'Refresh' }}
          </Button>

          <Button
            variant="filled"
            size="sm"
            :disabled="!canSendWhatsApp"
            @click="openRequestModal"
          >
            Request Data
          </Button>

          <Button
            size="sm"
            :disabled="!canExport"
            @click="exportQuarterlyToCSV"
          >
            <template #icon>
              <DocumentArrowDownIcon class="w-4 h-4" />
            </template>
            Export CSV
          </Button>

          <Button
            size="sm"
            :disabled="!canSendWhatsApp"
            title="Send quarterly report request via WhatsApp"
            @click="sendViaWhatsApp"
          >
            <template #icon>
              <ChatBubbleLeftIcon class="w-4 h-4" />
            </template>
            WhatsApp
          </Button>
        </div>
      </div>
    </Glass>

    <!-- Error -->
    <Glass
      v-if="quarterlyError"
      class="dc-error-banner"
      variant="regular"
      tint="rgba(239, 68, 68, 0.12)"
      role="alert"
    >
      <p class="text-sm font-medium text-red-700 m-0">{{ quarterlyError }}</p>
    </Glass>

    <!-- Loading -->
    <Glass v-if="quarterlyLoading" class="dc-empty-card" variant="regular">
      <div class="flex flex-col items-center justify-center py-8 gap-3">
        <Spinner size="lg" />
        <p class="text-sm font-medium text-slate-600 m-0">Loading quarterly data…</p>
      </div>
    </Glass>

    <!-- Quarter Selection Cards -->
    <div v-else-if="quarterlyData" class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <label
        v-for="quarter in [1, 2, 3, 4]"
        :key="quarter"
        class="cursor-pointer block"
      >
        <Glass
          class="dc-quarter-card"
          variant="regular"
          interactive
          :tint="selectedQuarters[`q${quarter}`] ? quarterTints[quarter] : undefined"
        >
          <div class="flex items-start gap-3">
            <Checkbox
              :model-value="selectedQuarters[`q${quarter}`] ?? false"
              class="mt-0.5 shrink-0"
              @update:model-value="selectedQuarters[`q${quarter}`] = $event"
            />
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-bold text-slate-900">{{ getQuarterName(quarter) }}</span>
                <span class="text-xs font-semibold text-indigo-700">
                  {{ (quarterlyData[`q${quarter}`]?.transactions || 0).toLocaleString() }} txns
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-1 m-0">{{ getQuarterDates(quarter) }}</p>
            </div>
          </div>
        </Glass>
      </label>
    </div>

    <!-- Bulk Select Bar -->
    <Glass
      v-if="quarterlyData && !quarterlyLoading && quarterlyPharmacies.length > 0"
      class="dc-bulk-bar"
      variant="regular"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="text-xs font-semibold uppercase tracking-wide text-slate-700">Bulk Select</span>
          <span class="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            {{ matchingPharmacies.length }} match
          </span>
        </div>
        <Button size="sm" @click="bulkOpen = !bulkOpen">
          {{ bulkOpen ? 'Hide' : 'Options' }}
        </Button>
      </div>

      <div v-if="bulkOpen" class="mt-3 pt-3 border-t border-slate-900/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            v-model="bulkMatchMode"
            :items="bulkMatchItems"
            size="sm"
          />
          <div class="flex items-center gap-1.5">
            <label for="bulk-min" class="text-xs font-medium text-slate-600 whitespace-nowrap">Min:</label>
            <Input
              id="bulk-min"
              v-model="bulkMinInput"
              type="number"
              min="0"
              size="sm"
              class="w-24"
            />
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <Button
              v-for="preset in bulkPresets"
              :key="preset.value"
              size="sm"
              :variant="bulkMinInput === preset.value ? 'filled' : 'glass'"
              @click="bulkMinInput = preset.value"
            >
              {{ preset.label }}
            </Button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            variant="filled"
            size="sm"
            :disabled="matchingPharmacies.length === 0"
            @click="applyBulkSelect(false)"
          >
            Select ({{ matchingPharmacies.length }})
          </Button>
          <Button
            size="sm"
            :disabled="matchingPharmacies.length === 0"
            @click="applyBulkSelect(true)"
          >
            Add
          </Button>
          <Button
            v-if="selectedCount > 0"
            size="sm"
            @click="clearSelection"
          >
            Clear ({{ selectedCount }})
          </Button>
        </div>
      </div>
    </Glass>

    <!-- Pharmacy Breakdown Table -->
    <Glass
      v-if="quarterlyData && !quarterlyLoading && filteredPharmacies.length > 0"
      class="dc-table-card"
      variant="regular"
    >
      <div class="px-5 py-4 border-b border-slate-900/10 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-slate-900 m-0">Pharmacy Sales Breakdown</h2>
          <p class="text-xs text-slate-600 mt-0.5 m-0">
            Showing {{ filteredPharmacies.length }} of {{ quarterlyPharmacies.length }} pharmacies
          </p>
        </div>
        <span v-if="selectedCount > 0" class="text-xs font-semibold text-indigo-700">
          {{ selectedCount }} selected
        </span>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-white/40 border-b border-slate-900/10">
            <tr>
              <th class="px-5 py-3 text-left">
                <Checkbox
                  :model-value="allPharmaciesSelected"
                  aria-label="Select all pharmacies"
                  @update:model-value="toggleAllPharmacies"
                />
              </th>
              <th class="hidden md:table-cell px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">#</th>
              <th class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">ID</th>
              <th v-if="selectedQuarters.q1" class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">Q1</th>
              <th v-if="selectedQuarters.q1" class="hidden lg:table-cell px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Q1 Dates</th>
              <th v-if="selectedQuarters.q2" class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">Q2</th>
              <th v-if="selectedQuarters.q2" class="hidden lg:table-cell px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Q2 Dates</th>
              <th v-if="selectedQuarters.q3" class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">Q3</th>
              <th v-if="selectedQuarters.q3" class="hidden lg:table-cell px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Q3 Dates</th>
              <th v-if="selectedQuarters.q4" class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">Q4</th>
              <th v-if="selectedQuarters.q4" class="hidden lg:table-cell px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Q4 Dates</th>
              <th class="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-700">Total</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-900/10">
            <tr
              v-for="(pharmacy, index) in filteredPharmacies"
              :key="pharmacy.company_id"
              class="hover:bg-white/40 transition-colors"
            >
              <td class="px-5 py-3.5">
                <Checkbox
                  :model-value="selectedPharmacies[pharmacy.company_id] ?? false"
                  @update:model-value="togglePharmacy(pharmacy.company_id)"
                />
              </td>
              <td class="hidden md:table-cell px-4 py-3.5 text-slate-500 font-medium">{{ index + 1 }}</td>
              <td class="px-4 py-3.5 text-slate-800 font-medium">{{ pharmacy.alternate_company_id || 'N/A' }}</td>
              <td v-if="selectedQuarters.q1" class="px-4 py-3.5 text-right text-slate-900">{{ pharmacy.q1_transactions || 0 }}</td>
              <td v-if="selectedQuarters.q1" class="hidden lg:table-cell px-4 py-3.5 text-slate-500 text-xs">{{ pharmacy.q1_date_range || '-' }}</td>
              <td v-if="selectedQuarters.q2" class="px-4 py-3.5 text-right text-slate-900">{{ pharmacy.q2_transactions || 0 }}</td>
              <td v-if="selectedQuarters.q2" class="hidden lg:table-cell px-4 py-3.5 text-slate-500 text-xs">{{ pharmacy.q2_date_range || '-' }}</td>
              <td v-if="selectedQuarters.q3" class="px-4 py-3.5 text-right text-slate-900">{{ pharmacy.q3_transactions || 0 }}</td>
              <td v-if="selectedQuarters.q3" class="hidden lg:table-cell px-4 py-3.5 text-slate-500 text-xs">{{ pharmacy.q3_date_range || '-' }}</td>
              <td v-if="selectedQuarters.q4" class="px-4 py-3.5 text-right text-slate-900">{{ pharmacy.q4_transactions || 0 }}</td>
              <td v-if="selectedQuarters.q4" class="hidden lg:table-cell px-4 py-3.5 text-slate-500 text-xs">{{ pharmacy.q4_date_range || '-' }}</td>
              <td class="px-5 py-3.5 text-right font-bold text-slate-900">
                {{ getPharmacyTotal(pharmacy) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Glass>

    <!-- Empty State -->
    <Glass
      v-else-if="!quarterlyLoading && (!quarterlyData || filteredPharmacies.length === 0)"
      class="dc-empty-card"
      variant="regular"
    >
      <div class="text-center py-8">
        <ChartBarIcon class="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <p class="text-sm font-medium text-slate-600 m-0">
          {{ quarterlyPharmacies.length > 0 ? 'No pharmacies match your search filter' : 'Click "Refresh" to load quarterly sales reports' }}
        </p>
      </div>
    </Glass>

    <!-- Request Data Modal -->
    <Modal v-model:open="requestModalOpen">
      <ModalHeader>
        <ModalTitle>Request Sales Dataset</ModalTitle>
        <ModalClose @click="requestModalOpen = false" />
      </ModalHeader>

      <div class="space-y-4 py-2 text-sm text-slate-700">
        <div class="rounded-xl bg-slate-900/5 p-3.5 space-y-1">
          <p class="m-0"><strong>Year:</strong> {{ quarterlyFilters.year }}</p>
          <p class="m-0"><strong>Date field:</strong> {{ quarterlyFilters.date_field === 'ddate' ? 'Transaction Date' : 'Actual Date' }}</p>
          <p class="m-0"><strong>Quarters:</strong> {{ getSelectedQuartersText() }}</p>
          <p class="m-0"><strong>Pharmacies:</strong> {{ selectedCount }} selected</p>
        </div>

        <div>
          <label for="request-notes" class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
            Notes (optional)
          </label>
          <textarea
            id="request-notes"
            v-model="requestNotes"
            rows="3"
            placeholder="Any specific format or column preferences…"
            class="w-full rounded-xl border border-slate-300 bg-white/80 p-3 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <p v-if="requestError" class="text-xs font-medium text-red-700 m-0" role="alert">
          {{ requestError }}
        </p>
        <p v-if="requestSuccess" class="text-xs font-medium text-emerald-700 m-0" role="status">
          {{ requestSuccess }}
        </p>
      </div>

      <ModalAction>
        <Button @click="requestModalOpen = false">Close</Button>
        <Button
          v-if="requestSuccess"
          variant="filled"
          @click="navigateTo('/dataconsumer/requests')"
        >
          View My Requests
        </Button>
        <Button
          v-else
          variant="filled"
          :loading="submittingRequest"
          :disabled="submittingRequest"
          @click="submitDataRequest"
        >
          {{ submittingRequest ? 'Submitting…' : 'Submit Request' }}
        </Button>
      </ModalAction>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ChatBubbleLeftIcon, ChartBarIcon, DocumentArrowDownIcon } from '@heroicons/vue/24/outline';
import { Button, Checkbox, Glass, Input, Modal, ModalAction, ModalClose, ModalHeader, ModalTitle, SearchField, SegmentedControl, Select, Spinner } from 'glisse-vue';
import { createReportsExportService } from '~/services/reports';
import { createDataRequestsService } from '~/services/dataRequests';

definePageMeta({
  layout: 'dataconsumer',
  middleware: 'data-consumer-auth',
});

interface PharmacyQuarterRow {
  company_id: number | string;
  alternate_company_id?: string | null;
  q1_transactions?: number | null;
  q2_transactions?: number | null;
  q3_transactions?: number | null;
  q4_transactions?: number | null;
  q1_date_range?: string | null;
  q2_date_range?: string | null;
  q3_date_range?: string | null;
  q4_date_range?: string | null;
  [key: string]: unknown;
}

interface QuarterSlot {
  transactions?: number | null;
  [key: string]: unknown;
}

interface QuarterlySummaryRaw {
  success?: boolean;
  message?: string;
  summary?: {
    q1?: QuarterSlot | null;
    q2?: QuarterSlot | null;
    q3?: QuarterSlot | null;
    q4?: QuarterSlot | null;
    [key: string]: QuarterSlot | null | undefined;
  } | null;
  pharmacies?: PharmacyQuarterRow[] | null;
}

const yearItems = [
  { value: '2024', label: '2024' },
  { value: '2025', label: '2025' },
  { value: '2026', label: '2026' },
  { value: '2027', label: '2027' },
];

const dateFieldItems = [
  { value: 'actual_date', label: 'Actual Date' },
  { value: 'ddate', label: 'Transaction Date' },
];

const quarterTints: Record<number, string> = {
  1: 'rgba(59, 130, 246, 0.1)',
  2: 'rgba(16, 185, 129, 0.1)',
  3: 'rgba(249, 115, 22, 0.1)',
  4: 'rgba(139, 92, 246, 0.1)',
};

const reportsExportService = createReportsExportService(useApi());
const dataRequestsService = createDataRequestsService(useApi());

const requestModalOpen = ref(false);
const requestNotes = ref('');
const submittingRequest = ref(false);
const requestError = ref('');
const requestSuccess = ref('');

const quarterlyLoading = ref(false);
const quarterlyError = ref('');
const quarterlyData = ref<QuarterlySummaryRaw['summary'] | null>(null);
const quarterlyPharmacies = ref<PharmacyQuarterRow[]>([]);
const pharmacySearch = ref('');

const quarterlyFilters = ref<{ year: string; date_field: string }>({
  year: String(new Date().getFullYear()),
  date_field: 'actual_date',
});

const selectedQuarters = ref<Record<string, boolean>>({
  q1: true,
  q2: true,
  q3: true,
  q4: true,
});

const selectedPharmacies = ref<Record<string | number, boolean>>({});
const bulkOpen = ref(false);
const bulkMatchMode = ref<'all' | 'any'>('all');
const bulkMinInput = ref('2000');

const bulkMatchItems = [
  { value: 'all', label: 'All Qs' },
  { value: 'any', label: 'Any Q' },
];

const bulkPresets = [
  { value: '1', label: '> 0' },
  { value: '500', label: '≥ 500' },
  { value: '1000', label: '≥ 1k' },
  { value: '2000', label: '≥ 2k' },
  { value: '5000', label: '≥ 5k' },
];

const activeQuarterKeys = computed<Array<'q1' | 'q2' | 'q3' | 'q4'>>(() =>
  (['q1', 'q2', 'q3', 'q4'] as const).filter((k) => selectedQuarters.value[k])
);

const matchingPharmacies = computed<PharmacyQuarterRow[]>(() => {
  const keys = activeQuarterKeys.value;
  if (keys.length === 0) return [];
  const minVal = Math.max(0, Number(bulkMinInput.value) || 0);
  return filteredPharmacies.value.filter((p) => {
    const counts = keys.map((k) => Number(p[`${k}_transactions`] ?? 0));
    return bulkMatchMode.value === 'all'
      ? counts.every((c) => c >= minVal)
      : counts.some((c) => c >= minVal);
  });
});

const applyBulkSelect = (append: boolean): void => {
  if (!append) {
    selectedPharmacies.value = {};
  }
  matchingPharmacies.value.forEach((p) => {
    selectedPharmacies.value[p.company_id] = true;
  });
};

const clearSelection = (): void => {
  selectedPharmacies.value = {};
};

const filteredPharmacies = computed<PharmacyQuarterRow[]>(() => {
  const q = pharmacySearch.value.trim().toLowerCase();
  if (!q) return quarterlyPharmacies.value;
  return quarterlyPharmacies.value.filter((p) =>
    String(p.alternate_company_id ?? p.company_id ?? '').toLowerCase().includes(q)
  );
});

const selectedCount = computed<number>(() =>
  quarterlyPharmacies.value.filter((p) => selectedPharmacies.value[p.company_id] === true).length
);

const allPharmaciesSelected = computed<boolean>(() =>
  filteredPharmacies.value.length > 0 &&
  filteredPharmacies.value.every((p) => selectedPharmacies.value[p.company_id] === true)
);

const canSendWhatsApp = computed<boolean>(() => {
  const hasSelectedQuarters = Object.values(selectedQuarters.value).some((v) => v);
  return quarterlyData.value !== null && quarterlyPharmacies.value.length > 0 && hasSelectedQuarters && selectedCount.value > 0;
});

const canExport = computed<boolean>(() =>
  quarterlyData.value !== null && !quarterlyLoading.value && selectedCount.value > 0
);

const getQuarterName = (index: number): string => `Q${index}`;

const getQuarterDates = (index: number): string => {
  const ranges: Record<number, string> = {
    1: 'Jan 1 – Mar 31',
    2: 'Apr 1 – Jun 30',
    3: 'Jul 1 – Sep 30',
    4: 'Oct 1 – Dec 31',
  };
  return ranges[index] ?? '';
};

const getPharmacyTotal = (pharmacy: PharmacyQuarterRow): number => {
  let total = 0;
  if (selectedQuarters.value.q1) total += pharmacy.q1_transactions ?? 0;
  if (selectedQuarters.value.q2) total += pharmacy.q2_transactions ?? 0;
  if (selectedQuarters.value.q3) total += pharmacy.q3_transactions ?? 0;
  if (selectedQuarters.value.q4) total += pharmacy.q4_transactions ?? 0;
  return total;
};

const togglePharmacy = (pharmacyId: string | number): void => {
  selectedPharmacies.value[pharmacyId] = !(selectedPharmacies.value[pharmacyId] === true);
};

const toggleAllPharmacies = (): void => {
  if (allPharmaciesSelected.value) {
    filteredPharmacies.value.forEach((p) => {
      selectedPharmacies.value[p.company_id] = false;
    });
  } else {
    filteredPharmacies.value.forEach((p) => {
      selectedPharmacies.value[p.company_id] = true;
    });
  }
};

const fetchQuarterlyData = async (forceRefresh: boolean | Event = false): Promise<void> => {
  quarterlyLoading.value = true;
  quarterlyError.value = '';
  quarterlyData.value = null;
  quarterlyPharmacies.value = [];

  try {
    const raw = await reportsExportService.getQuarterlySummary({
      year: quarterlyFilters.value.year,
      dateField: quarterlyFilters.value.date_field,
      forceRefresh: forceRefresh === true,
    });
    const data = raw as unknown as QuarterlySummaryRaw;

    if (data.success) {
      quarterlyData.value = data.summary ?? null;
      quarterlyPharmacies.value = data.pharmacies ?? [];
    } else {
      throw new Error(data.message ?? 'Failed to fetch quarterly data');
    }
  } catch (err) {
    console.error('Error fetching quarterly data:', err);
    quarterlyError.value = err instanceof Error ? err.message : 'Failed to fetch quarterly data';
  } finally {
    quarterlyLoading.value = false;
  }
};

const getSelectedQuartersText = (): string => {
  const quarters: string[] = [];
  if (selectedQuarters.value.q1) quarters.push('Q1');
  if (selectedQuarters.value.q2) quarters.push('Q2');
  if (selectedQuarters.value.q3) quarters.push('Q3');
  if (selectedQuarters.value.q4) quarters.push('Q4');
  return quarters.length > 0 ? quarters.join(', ') : 'None selected';
};

const getSelectedPharmaciesText = (): string => {
  const pharmacies = quarterlyPharmacies.value.filter((p) => selectedPharmacies.value[p.company_id] === true);
  if (pharmacies.length === 0) return 'No pharmacies selected';
  return pharmacies.map((p) => String(p.alternate_company_id ?? p.company_id)).join(', ');
};

const sendViaWhatsApp = (): void => {
  if (!canSendWhatsApp.value) return;

  const year = quarterlyFilters.value.year;
  const quarters = getSelectedQuartersText();
  const pharmacies = getSelectedPharmaciesText();
  const message = `${year} Sales Quarterly Report Request\n\nQuarters: ${quarters}\n\nPharmacies:\n${pharmacies}`;

  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
};

const exportQuarterlyToCSV = (): void => {
  const selectedPharmacyList = quarterlyPharmacies.value.filter((p) => selectedPharmacies.value[p.company_id] === true);
  if (selectedPharmacyList.length === 0) return;

  let csv = 'Alternate ID';
  if (selectedQuarters.value.q1) csv += ',Q1,Q1 Dates';
  if (selectedQuarters.value.q2) csv += ',Q2,Q2 Dates';
  if (selectedQuarters.value.q3) csv += ',Q3,Q3 Dates';
  if (selectedQuarters.value.q4) csv += ',Q4,Q4 Dates';
  csv += ',Total\n';

  selectedPharmacyList.forEach((pharmacy) => {
    csv += `"${pharmacy.alternate_company_id ?? 'N/A'}"`;
    if (selectedQuarters.value.q1) csv += `,${pharmacy.q1_transactions ?? 0},"${pharmacy.q1_date_range ?? '-'}"`;
    if (selectedQuarters.value.q2) csv += `,${pharmacy.q2_transactions ?? 0},"${pharmacy.q2_date_range ?? '-'}"`;
    if (selectedQuarters.value.q3) csv += `,${pharmacy.q3_transactions ?? 0},"${pharmacy.q3_date_range ?? '-'}"`;
    if (selectedQuarters.value.q4) csv += `,${pharmacy.q4_transactions ?? 0},"${pharmacy.q4_date_range ?? '-'}"`;
    csv += `,${getPharmacyTotal(pharmacy)}\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sales-quarterly-report-${quarterlyFilters.value.year}-${new Date().toISOString().split('T')[0]!}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);
};

const openRequestModal = (): void => {
  requestError.value = '';
  requestSuccess.value = '';
  requestModalOpen.value = true;
};

const submitDataRequest = async (): Promise<void> => {
  const quarters: string[] = [];
  if (selectedQuarters.value.q1) quarters.push('Q1');
  if (selectedQuarters.value.q2) quarters.push('Q2');
  if (selectedQuarters.value.q3) quarters.push('Q3');
  if (selectedQuarters.value.q4) quarters.push('Q4');

  const pharmacies = quarterlyPharmacies.value
    .filter((p) => selectedPharmacies.value[p.company_id] === true)
    .map((p) => ({
      company_id: p.company_id,
      alternate_company_id: p.alternate_company_id ?? null,
    }));

  if (quarters.length === 0 || pharmacies.length === 0) {
    requestError.value = 'Select at least one quarter and one pharmacy.';
    return;
  }

  submittingRequest.value = true;
  requestError.value = '';
  try {
    const res = await dataRequestsService.createRequest({
      report_type: 'sales',
      report_year: Number(quarterlyFilters.value.year),
      date_field: quarterlyFilters.value.date_field,
      quarters,
      pharmacies,
      notes: requestNotes.value.trim() || undefined,
    });
    requestSuccess.value = `Request ${res.data?.request_number || ''} submitted. You will be notified when the file is ready.`;
    requestNotes.value = '';
  } catch (err) {
    requestError.value = err instanceof Error ? err.message : 'Failed to submit request';
  } finally {
    submittingRequest.value = false;
  }
};

onMounted(() => {
  if (window.innerWidth >= 768) bulkOpen.value = true;
  void fetchQuarterlyData();
});
</script>

<style scoped>
.dc-filter-bar,
.dc-bulk-bar {
  border-radius: 20px;
  padding: 14px 16px;
}

.dc-error-banner {
  border-radius: 16px;
  padding: 14px 18px;
}

.dc-quarter-card {
  border-radius: 18px;
  padding: 14px 16px;
}

.dc-table-card {
  border-radius: 22px;
  overflow: hidden;
}

.dc-empty-card {
  border-radius: 22px;
  padding: 24px;
}
</style>
