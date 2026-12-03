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
              v-if="item.status === 'pending'"
              type="button"
              class="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              @click="setInProgress(item.id)"
            >
              Mark In Progress
            </button>

            <label class="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
              <span>{{ uploadingId === item.id ? 'Uploading...' : item.status === 'ready' ? 'Replace File' : 'Upload & Fulfill' }}</span>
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

        <p v-if="item.file_name" class="text-xs text-emerald-700 font-medium">
          Uploaded: {{ item.file_name }}
          <span v-if="item.fulfilled_by_username">by @{{ item.fulfilled_by_username }}</span>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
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

const loadRequests = async (): Promise<void> => {
  loading.value = true;
  error.value = '';
  try {
    const res = await service.list(statusFilter.value || undefined);
    requests.value = Array.isArray(res.data) ? res.data : [];
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load data requests';
  } finally {
    loading.value = false;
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
</script>
