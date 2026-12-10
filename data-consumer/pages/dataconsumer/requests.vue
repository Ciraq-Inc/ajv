<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">My Data Requests</h1>
        <p class="mt-1 text-sm text-slate-600">
          Track your submitted requests and download fulfilled datasets.
        </p>
      </div>
      <div class="flex items-center gap-2.5">
        <Button :loading="loading" :disabled="loading" @click="loadRequests">
          Refresh
        </Button>
        <Button variant="filled" @click="navigateTo('/dataconsumer/sales-reports')">
          New Request
        </Button>
      </div>
    </div>

    <Glass
      v-if="error"
      class="dc-alert-card"
      variant="regular"
      tint="rgba(239, 68, 68, 0.1)"
      role="alert"
    >
      <p class="text-sm font-medium text-red-700 m-0">{{ error }}</p>
    </Glass>

    <Glass v-if="loading" class="dc-panel-card" variant="regular">
      <div class="flex flex-col items-center justify-center py-10 gap-3">
        <Spinner size="lg" />
        <p class="text-sm font-medium text-slate-600 m-0">Loading your requests…</p>
      </div>
    </Glass>

    <Glass v-else-if="requests.length === 0" class="dc-panel-card" variant="regular">
      <div class="text-center py-10">
        <InboxArrowDownIcon class="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h2 class="text-base font-semibold text-slate-900 m-0">No data requests yet</h2>
        <p class="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
          Select quarters and pharmacies on Sales Reports and click “Request Data” to submit a request.
        </p>
        <div class="mt-5">
          <Button variant="filled" @click="navigateTo('/dataconsumer/sales-reports')">
            Go to Sales Reports
          </Button>
        </div>
      </div>
    </Glass>

    <div v-else class="space-y-4">
      <Glass
        v-for="reqItem in requests"
        :key="reqItem.id"
        class="dc-request-card"
        variant="regular"
        :tint="reqItem.status === 'ready' ? 'rgba(16, 185, 129, 0.08)' : undefined"
      >
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="text-sm font-bold text-slate-900 font-mono">{{ reqItem.request_number }}</span>
              <span :class="['dc-status-pill', `status-${reqItem.status}`]">
                {{ statusLabel(reqItem.status) }}
              </span>
              <span class="text-xs text-slate-500">
                {{ formatDate(reqItem.created_at) }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-700">
              <span><strong>Year:</strong> {{ reqItem.report_year }}</span>
              <span><strong>Quarters:</strong> {{ (reqItem.quarters || []).join(', ') }}</span>
              <span><strong>Pharmacies:</strong> {{ (reqItem.pharmacies || []).length }}</span>
              <span><strong>Date field:</strong> {{ reqItem.date_field === 'ddate' ? 'Transaction Date' : 'Actual Date' }}</span>
            </div>

            <p v-if="reqItem.notes" class="text-xs text-slate-600 m-0">
              <strong>Note:</strong> {{ reqItem.notes }}
            </p>
            <p v-if="reqItem.status === 'rejected' && reqItem.rejection_reason" class="text-xs text-red-700 m-0">
              <strong>Reason:</strong> {{ reqItem.rejection_reason }}
            </p>
            <p v-if="reqItem.status === 'ready' && reqItem.file_name" class="text-xs text-emerald-700 font-medium m-0">
              Raw: {{ reqItem.file_name }}
              <span v-if="reqItem.file_size">({{ formatSize(reqItem.file_size) }})</span>
              <span v-if="reqItem.summary_file_name">
                · Summary: {{ reqItem.summary_file_name }}
                <span v-if="reqItem.summary_file_size">({{ formatSize(reqItem.summary_file_size) }})</span>
              </span>
              <span v-if="reqItem.locations_file_name">
                · Locations: {{ reqItem.locations_file_name }}
                <span v-if="reqItem.locations_file_size">({{ formatSize(reqItem.locations_file_size) }})</span>
              </span>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              v-if="reqItem.status === 'ready' && reqItem.locations_file_name"
              variant="glass"
              :loading="downloadingKey === `${reqItem.id}-locations`"
              :disabled="downloadingKey === `${reqItem.id}-locations`"
              @click="handleDownload(reqItem, 'locations')"
            >
              <template #icon>
                <ArrowDownTrayIcon class="w-4 h-4" />
              </template>
              {{ downloadingKey === `${reqItem.id}-locations` ? 'Downloading…' : 'Locations' }}
            </Button>
            <Button
              v-if="reqItem.status === 'ready' && reqItem.summary_file_name"
              variant="glass"
              :loading="downloadingKey === `${reqItem.id}-summary`"
              :disabled="downloadingKey === `${reqItem.id}-summary`"
              @click="handleDownload(reqItem, 'summary')"
            >
              <template #icon>
                <ArrowDownTrayIcon class="w-4 h-4" />
              </template>
              {{ downloadingKey === `${reqItem.id}-summary` ? 'Downloading…' : 'Summary' }}
            </Button>
            <Button
              v-if="reqItem.status === 'ready'"
              variant="filled"
              :loading="downloadingKey === `${reqItem.id}-raw`"
              :disabled="downloadingKey === `${reqItem.id}-raw`"
              @click="handleDownload(reqItem, 'raw')"
            >
              <template #icon>
                <ArrowDownTrayIcon class="w-4 h-4" />
              </template>
              {{ downloadingKey === `${reqItem.id}-raw` ? 'Downloading…' : 'Raw Data' }}
            </Button>
            <span v-else-if="reqItem.status === 'pending'" class="text-xs font-medium text-slate-500">
              Awaiting preparation
            </span>
            <span v-else-if="reqItem.status === 'in_progress'" class="text-xs font-medium text-indigo-700">
              Being prepared…
            </span>
          </div>
        </div>

        <div
          v-if="downloadingKey && downloadingKey.startsWith(`${reqItem.id}-`) && downloadProgress"
          class="mt-3 pt-3 border-t border-slate-200/70 space-y-1.5"
        >
          <div class="flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>Downloading {{ downloadingKey.endsWith('-locations') ? 'Locations' : downloadingKey.endsWith('-summary') ? 'Summary' : 'Raw Data' }}…</span>
            <span class="tabular-nums">
              <template v-if="downloadProgress.percent !== null">{{ downloadProgress.percent }}% · </template>
              {{ formatSize(downloadProgress.loaded) }}
              <template v-if="downloadProgress.total"> / {{ formatSize(downloadProgress.total) }}</template>
            </span>
          </div>
          <Progress :value="downloadProgress.percent ?? 0" :max="100" />
        </div>
      </Glass>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ArrowDownTrayIcon, InboxArrowDownIcon } from '@heroicons/vue/24/outline';
import { Button, Glass, Progress, Spinner } from 'glisse-vue';
import type { DownloadProgress } from '~/composables/useApi';
import { createDataRequestsService, type DataRequestRow } from '~/services/dataRequests';

definePageMeta({
  layout: 'dataconsumer',
  middleware: 'data-consumer-auth',
});

const service = createDataRequestsService(useApi());
const requests = ref<DataRequestRow[]>([]);
const loading = ref(true);
const error = ref('');
const downloadingKey = ref<string | null>(null);
const downloadProgress = ref<DownloadProgress | null>(null);

const statusLabel = (status: DataRequestRow['status']): string => {
  switch (status) {
    case 'ready': return 'Ready to Download';
    case 'in_progress': return 'In Progress';
    case 'rejected': return 'Rejected';
    default: return 'Pending';
  }
};

const formatDate = (iso: string): string => {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const loadRequests = async (): Promise<void> => {
  loading.value = true;
  error.value = '';
  try {
    const res = await service.listRequests();
    requests.value = Array.isArray(res.data) ? res.data : [];
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load requests';
  } finally {
    loading.value = false;
  }
};

const handleDownload = async (item: DataRequestRow, kind: 'raw' | 'summary' | 'locations' = 'raw'): Promise<void> => {
  const fileMeta = {
    raw: { name: item.file_name, size: item.file_size },
    summary: { name: item.summary_file_name, size: item.summary_file_size },
    locations: { name: item.locations_file_name, size: item.locations_file_size },
  }[kind];
  downloadingKey.value = `${item.id}-${kind}`;
  downloadProgress.value = { loaded: 0, total: fileMeta.size ?? null, percent: 0 };
  error.value = '';
  try {
    await service.downloadRequest(item.id, fileMeta.name, kind, (progress) => {
      downloadProgress.value = progress;
    }, fileMeta.size);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to download file';
  } finally {
    downloadingKey.value = null;
    downloadProgress.value = null;
  }
};

onMounted(() => { void loadRequests(); });
</script>

<style scoped>
.dc-panel-card,
.dc-request-card {
  border-radius: 22px;
  padding: 20px 22px;
}

.dc-alert-card {
  border-radius: 16px;
  padding: 14px 18px;
}

.dc-status-pill {
  padding: 3px 10px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.status-pending {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

.status-in_progress {
  background: rgba(91, 75, 216, 0.14);
  color: #4f3cc9;
}

.status-ready {
  background: rgba(16, 185, 129, 0.16);
  color: #047857;
}

.status-rejected {
  background: rgba(239, 68, 68, 0.15);
  color: #b91c1c;
}
</style>
