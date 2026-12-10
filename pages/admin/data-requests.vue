<template>
  <div class="p-6 max-w-6xl mx-auto space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Data Consumer Requests</h1>
        <p class="text-sm text-slate-600 mt-1">
          Review third-party data requests, prepare the requested dataset, and upload it for the consumer to download.
        </p>
      </div>
      <div class="flex items-center gap-3">
        <select
          v-model="statusFilter"
          class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          @change="loadRequests"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="ready">Ready</option>
          <option value="rejected">Rejected</option>
        </select>
        <button
          type="button"
          class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          :disabled="loading"
          @click="loadRequests"
        >
          {{ loading ? 'Loading...' : 'Refresh' }}
        </button>
      </div>
    </div>

    <div v-if="error" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {{ error }}
    </div>

    <div v-if="loading" class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
      Loading data requests...
    </div>

    <div v-else-if="requests.length === 0" class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
      No data consumer requests found.
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="item in requests"
        :key="item.id"
        class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
      >
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="font-mono text-sm font-bold text-slate-900">{{ item.request_number }}</span>
              <span :class="['rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase', statusBadgeClass(item.status)]">
                {{ item.status.replace('_', ' ') }}
              </span>
              <span class="text-xs text-slate-500">{{ formatDate(item.created_at) }}</span>
            </div>
            <p class="text-sm font-medium text-slate-800">
              {{ consumerLabel(item) }}
              <span v-if="item.consumer_email" class="text-slate-500 font-normal">({{ item.consumer_email }})</span>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="item.status !== 'rejected'"
              type="button"
              :disabled="generatingId === item.id || (item.status === 'in_progress' && !item.generation_error)"
              class="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              @click="openGenerateModal(item)"
            >
              <svg
                v-if="generatingId === item.id || (item.status === 'in_progress' && !item.generation_error)"
                class="h-3.5 w-3.5 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>
                {{
                  generatingId === item.id
                    ? 'Starting...'
                    : item.status === 'in_progress' && !item.generation_error
                      ? 'Preparing...'
                      : item.status === 'ready'
                        ? 'Regenerate Raw + Summary'
                        : 'Generate & Fulfill'
                }}
              </span>
            </button>

            <button
              v-if="item.status === 'pending'"
              type="button"
              class="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              @click="setInProgress(item.id)"
            >
              Mark In Progress
            </button>

            <label class="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
              <span>{{ uploadingId === item.id ? 'Uploading...' : item.status === 'ready' ? 'Replace File' : 'Upload Manually' }}</span>
              <input
                type="file"
                class="hidden"
                :disabled="uploadingId === item.id"
                @change="onFileSelected(item.id, $event)"
              >
            </label>

            <button
              v-if="item.status !== 'ready' && item.status !== 'rejected'"
              type="button"
              class="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              @click="rejectItem(item.id)"
            >
              Reject
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
          <div><span class="font-semibold text-slate-500">Type:</span> {{ item.report_type }}</div>
          <div><span class="font-semibold text-slate-500">Year:</span> {{ item.report_year }}</div>
          <div><span class="font-semibold text-slate-500">Date Field:</span> {{ item.date_field }}</div>
          <div><span class="font-semibold text-slate-500">Quarters:</span> {{ (item.quarters || []).join(', ') }}</div>
        </div>

        <div class="text-xs text-slate-600">
          <span class="font-semibold text-slate-700">Pharmacies ({{ (item.pharmacies || []).length }}):</span>
          {{ (item.pharmacies || []).map(p => p.alternate_company_id || p.company_id).join(', ') }}
        </div>

        <p v-if="item.notes" class="text-xs text-slate-600">
          <span class="font-semibold text-slate-700">Consumer Note:</span> {{ item.notes }}
        </p>

        <div
          v-if="item.status === 'in_progress' && !item.generation_error"
          class="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900"
          role="status"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 font-medium">
              <svg
                class="h-4 w-4 shrink-0 animate-spin text-indigo-600"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>
                {{ item.generation_stage || 'Preparing raw data & summary… Depending on the size of the data, this might take a while.' }}
              </span>
            </div>
            <span v-if="typeof item.generation_progress === 'number'" class="font-semibold tabular-nums text-indigo-700">
              {{ item.generation_progress }}%
            </span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
            <div
              class="h-full rounded-full bg-indigo-600 transition-all duration-500"
              :style="{ width: `${typeof item.generation_progress === 'number' ? Math.max(4, item.generation_progress) : 15}%` }"
            />
          </div>
        </div>

        <p v-if="item.generation_error" class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <span class="font-semibold">Generation Error:</span> {{ item.generation_error }}
        </p>

        <div v-if="item.file_name || item.summary_file_name || item.locations_file_name" class="flex flex-wrap items-center gap-3 text-xs text-emerald-700 font-medium">
          <span v-if="item.file_name">Raw: {{ item.file_name }}</span>
          <span v-if="item.summary_file_name">Summary: {{ item.summary_file_name }}</span>
          <span v-if="item.locations_file_name">Locations: {{ item.locations_file_name }}</span>
          <span v-if="item.fulfilled_by_username" class="text-slate-500 font-normal">by @{{ item.fulfilled_by_username }}</span>
        </div>
      </div>
    </div>

    <!-- Generate & Fulfill Column Selector Modal -->
    <div
      v-if="generateModalItem"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 pt-16 backdrop-blur-sm"
      @click="generateModalItem = null"
    >
      <div class="mx-4 mb-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl" @click.stop>
        <div class="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 class="text-base font-semibold text-slate-900">
              Generate Raw Data &amp; Summary ({{ generateModalItem.request_number }})
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">
              {{ generateModalItem.report_type }} · {{ generateModalItem.report_year }} ({{ (generateModalItem.quarters || []).join(', ') }}) · {{ (generateModalItem.pharmacies || []).length }} pharmacies.
              Sensitive identity columns are unchecked by default.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            @click="generateModalItem = null"
          >
            ✕
          </button>
        </div>

        <div class="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            @click="resetConsumerSafeColumns(generateModalItem.report_type)"
          >
            Consumer-Safe Defaults
          </button>
          <button
            type="button"
            class="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            @click="modalColumns.forEach(c => { c.selected = true; })"
          >
            Select All
          </button>
          <button
            type="button"
            class="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            @click="modalColumns.forEach(c => { c.selected = false; })"
          >
            Deselect All
          </button>
        </div>

        <div class="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-100 p-3">
          <label
            v-for="col in modalColumns"
            :key="col.key"
            class="flex cursor-pointer items-center gap-2 rounded-lg p-2 hover:bg-slate-50"
          >
            <input
              v-model="col.selected"
              type="checkbox"
              class="h-4 w-4 rounded text-indigo-600 focus:ring-2 focus:ring-indigo-500"
            >
            <span class="text-sm text-slate-700">{{ col.label }}</span>
          </label>
        </div>

        <div class="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            @click="generateModalItem = null"
          >
            Cancel
          </button>
          <button
            type="button"
            :disabled="!modalColumns.some(c => c.selected) || generatingId === generateModalItem.id"
            class="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            @click="confirmGenerate"
          >
            {{ generatingId === generateModalItem.id ? 'Starting...' : 'Generate Raw + Summary' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { createAdminDataRequestsService, type AdminDataRequestRow } from '~/services/admin/dataRequestsService';

definePageMeta({
  layout: 'admin-layout',
  middleware: 'admin-auth',
  requiredRole: 'admin',
});

const service = createAdminDataRequestsService(useApi());
const requests = ref<AdminDataRequestRow[]>([]);
const loading = ref(true);
const error = ref('');
const statusFilter = ref('');
const uploadingId = ref<number | null>(null);
const generatingId = ref<number | null>(null);
const generateModalItem = ref<AdminDataRequestRow | null>(null);
const modalColumns = ref<Array<{ key: string; label: string; selected: boolean }>>([]);
let pollTimer: ReturnType<typeof setInterval> | null = null;

const SALES_COLUMN_OPTIONS: Array<{ key: string; label: string; defaultSafe: boolean }> = [
  { key: 'id', label: 'ID', defaultSafe: true },
  { key: 'company_id', label: 'Company ID (Internal)', defaultSafe: false },
  { key: 'company_name', label: 'Company Name (Identity)', defaultSafe: false },
  { key: 'alternate_company_id', label: 'Alternate Company ID', defaultSafe: true },
  { key: 'sale_id', label: 'Sale ID', defaultSafe: true },
  { key: 'sale_date', label: 'Sale Date', defaultSafe: true },
  { key: 'product_id', label: 'Product ID', defaultSafe: true },
  { key: 'product_name', label: 'Product Name', defaultSafe: true },
  { key: 'strength', label: 'Strength', defaultSafe: true },
  { key: 'unit', label: 'Unit', defaultSafe: true },
  { key: 'quantity', label: 'Quantity', defaultSafe: true },
  { key: 'unit_cost', label: 'Unit Cost', defaultSafe: true },
  { key: 'unit_price', label: 'Unit Price', defaultSafe: true },
  { key: 'total_cost', label: 'Total Cost', defaultSafe: false },
  { key: 'total_price', label: 'Total Price', defaultSafe: false },
  { key: 'profit', label: 'Profit', defaultSafe: false },
  { key: 'profit_margin_percent', label: 'Profit Margin %', defaultSafe: false },
  { key: 'customer_name', label: 'Customer Name (PII)', defaultSafe: false },
  { key: 'created_at', label: 'Created At', defaultSafe: false },
  { key: 'updated_at', label: 'Updated At', defaultSafe: false },
];

const PURCHASE_COLUMN_OPTIONS: Array<{ key: string; label: string; defaultSafe: boolean }> = [
  { key: 'id', label: 'ID', defaultSafe: true },
  { key: 'company_id', label: 'Company ID (Internal)', defaultSafe: false },
  { key: 'company_name', label: 'Company Name (Identity)', defaultSafe: false },
  { key: 'alternate_company_id', label: 'Alternate Company ID', defaultSafe: true },
  { key: 'invoice_id', label: 'Invoice ID', defaultSafe: true },
  { key: 'invoice_date', label: 'Invoice Date', defaultSafe: true },
  { key: 'product_id', label: 'Product ID', defaultSafe: true },
  { key: 'product_name', label: 'Product Name', defaultSafe: true },
  { key: 'strength', label: 'Strength', defaultSafe: true },
  { key: 'unit', label: 'Unit', defaultSafe: true },
  { key: 'quantity', label: 'Quantity', defaultSafe: true },
  { key: 'unit_cost', label: 'Unit Cost', defaultSafe: true },
  { key: 'total_cost', label: 'Total Cost', defaultSafe: false },
  { key: 'supplier_id', label: 'Supplier ID', defaultSafe: true },
  { key: 'supplier_name', label: 'Supplier Name', defaultSafe: true },
  { key: 'created_at', label: 'Created At', defaultSafe: false },
  { key: 'updated_at', label: 'Updated At', defaultSafe: false },
];

const resetConsumerSafeColumns = (reportType: 'sales' | 'purchases'): void => {
  const defs = reportType === 'purchases' ? PURCHASE_COLUMN_OPTIONS : SALES_COLUMN_OPTIONS;
  modalColumns.value = defs.map(d => ({ key: d.key, label: d.label, selected: d.defaultSafe }));
};

const openGenerateModal = (item: AdminDataRequestRow): void => {
  resetConsumerSafeColumns(item.report_type);
  generateModalItem.value = item;
};

const syncPolling = (): void => {
  const hasInProgress = requests.value.some(r => r.status === 'in_progress' && !r.generation_error);
  if (hasInProgress && !pollTimer) {
    pollTimer = setInterval(() => {
      void loadRequests(true);
    }, 2000);
  } else if (!hasInProgress && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
};

const confirmGenerate = async (): Promise<void> => {
  const item = generateModalItem.value;
  if (!item) return;
  const cols = modalColumns.value.filter(c => c.selected).map(c => c.key);
  if (cols.length === 0) return;

  generatingId.value = item.id;
  error.value = '';
  try {
    await service.generate(item.id, cols);
    generateModalItem.value = null;
    await loadRequests();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to start generation';
  } finally {
    generatingId.value = null;
  }
};

const consumerLabel = (item: AdminDataRequestRow): string => {
  const full = `${item.consumer_fname || ''} ${item.consumer_lname || ''}`.trim();
  return full || item.consumer_username || `Consumer #${item.data_consumer_id}`;
};

const statusBadgeClass = (status: AdminDataRequestRow['status']): string => {
  switch (status) {
    case 'ready': return 'bg-emerald-100 text-emerald-800';
    case 'in_progress': return 'bg-indigo-100 text-indigo-800';
    case 'rejected': return 'bg-red-100 text-red-800';
    default: return 'bg-amber-100 text-amber-800';
  }
};

const formatDate = (iso: string): string => {
  try { return new Date(iso).toLocaleString(); } catch { return iso; }
};

const loadRequests = async (silent = false): Promise<void> => {
  if (!silent) loading.value = true;
  error.value = '';
  try {
    const res = await service.list(statusFilter.value || undefined);
    requests.value = Array.isArray(res.data) ? res.data : [];
    syncPolling();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load data requests';
  } finally {
    if (!silent) loading.value = false;
  }
};

const setInProgress = async (id: number): Promise<void> => {
  try {
    await service.markInProgress(id);
    await loadRequests();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to update status';
  }
};

const onFileSelected = async (id: number, event: Event): Promise<void> => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  uploadingId.value = id;
  error.value = '';
  try {
    await service.fulfill(id, file);
    await loadRequests();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to upload file';
  } finally {
    uploadingId.value = null;
    input.value = '';
  }
};

const rejectItem = async (id: number): Promise<void> => {
  const reason = window.prompt('Reason for rejecting this request (optional):') ?? '';
  try {
    await service.reject(id, reason);
    await loadRequests();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to reject request';
  }
};

onMounted(() => { void loadRequests(); });

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});
</script>
