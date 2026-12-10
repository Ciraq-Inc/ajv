<template>
  <div class="dashboard-container">
    <header class="page-header">
      <div>
        <h1>Welcome, {{ displayName }}</h1>
        <p class="subtitle">Track your data requests, download fulfilled datasets, or start a new request.</p>
      </div>
      <div class="header-actions">
        <Button size="sm" variant="glass" @click="navigateTo('/dataconsumer/requests')">
          All Requests
        </Button>
        <Button size="sm" variant="filled" @click="navigateTo('/dataconsumer/sales-reports')">
          New Request
        </Button>
      </div>
    </header>

    <!-- Primary: Your Data Requests -->
    <section class="requests-section">
      <div class="section-heading">
        <div>
          <h2>Your Data Requests</h2>
          <p v-if="!loading && requests.length > 0" class="section-sub">
            <span v-if="readyRequests.length > 0">
              {{ readyRequests.length }} ready to download ·
            </span>
            {{ requests.length }} total {{ requests.length === 1 ? 'request' : 'requests' }}
          </p>
        </div>
        <Button
          v-if="requests.length > 0"
          size="sm"
          variant="glass"
          @click="fetchRequests"
          :disabled="loading"
        >
          Refresh
        </Button>
      </div>

      <Glass v-if="loading" variant="card" class="state-card">
        <div class="state-inner">
          <Spinner size="md" />
          <p>Loading your data requests...</p>
        </div>
      </Glass>

      <Glass v-else-if="error" variant="card" class="state-card error-card">
        <div class="state-inner">
          <p class="error-text">{{ error }}</p>
          <Button size="sm" variant="glass" @click="fetchRequests">Retry</Button>
        </div>
      </Glass>

      <!-- Empty state: prompt to create a new request -->
      <Glass v-else-if="requests.length === 0" variant="card" class="empty-card">
        <div class="empty-inner">
          <div class="empty-icon-wrap">
            <InboxArrowDownIcon class="empty-icon" />
          </div>
          <div class="empty-copy">
            <h3>No data requests yet</h3>
            <p>
              Select the quarters and pharmacies you need from Sales Reports or Purchase Reports to submit your first data request.
            </p>
          </div>
          <div class="empty-actions">
            <Button variant="filled" @click="navigateTo('/dataconsumer/sales-reports')">
              <template #icon><ChartBarIcon /></template>
              New Sales Data Request
            </Button>
            <Button variant="glass" @click="navigateTo('/dataconsumer/purchase-reports')">
              <template #icon><DocumentChartBarIcon /></template>
              New Purchase Data Request
            </Button>
          </div>
        </div>
      </Glass>

      <!-- Requests list: ready first with 1-click download, then recent pending/in-progress/rejected -->
      <div v-else class="requests-stack">
        <Glass
          v-for="item in readyRequests"
          :key="`ready-${item.id}`"
          variant="card"
          class="request-card request-card--ready"
        >
          <div class="request-row">
            <div class="request-main">
              <div class="request-title-row">
                <span class="req-num">{{ item.request_number }}</span>
                <span class="status-pill status-ready">Ready to Download</span>
                <span class="type-pill">{{ item.report_type === 'sales' ? 'Sales' : 'Purchases' }} · {{ item.report_year }}</span>
              </div>
              <p class="request-meta">
                Quarters: <strong>{{ (item.quarters || []).join(', ') }}</strong>
                · {{ (item.pharmacies || []).length }} {{ (item.pharmacies || []).length === 1 ? 'pharmacy' : 'pharmacies' }}
                <span v-if="item.file_name"> · {{ item.file_name }} ({{ formatSize(item.file_size) }})</span>
              </p>
              <p v-if="item.fulfilled_at" class="request-submeta">
                Fulfilled {{ formatDate(item.fulfilled_at) }}
              </p>
            </div>
            <div class="request-action">
              <Button
                v-if="item.locations_file_name"
                variant="glass"
                :loading="downloadingKey === `${item.id}-locations`"
                :disabled="downloadingKey === `${item.id}-locations`"
                @click="handleDownload(item, 'locations')"
              >
                <template #icon><ArrowDownTrayIcon /></template>
                Locations
              </Button>
              <Button
                v-if="item.summary_file_name"
                variant="glass"
                :loading="downloadingKey === `${item.id}-summary`"
                :disabled="downloadingKey === `${item.id}-summary`"
                @click="handleDownload(item, 'summary')"
              >
                <template #icon><ArrowDownTrayIcon /></template>
                Summary
              </Button>
              <Button
                variant="filled"
                :loading="downloadingKey === `${item.id}-raw`"
                :disabled="downloadingKey === `${item.id}-raw`"
                @click="handleDownload(item, 'raw')"
              >
                <template #icon><ArrowDownTrayIcon /></template>
                Raw Data
              </Button>
            </div>
          </div>

          <div
            v-if="downloadingKey && downloadingKey.startsWith(`${item.id}-`) && downloadProgress"
            class="download-progress-wrap"
          >
            <div class="download-progress-meta">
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

        <Glass
          v-for="item in otherRecentRequests"
          :key="`other-${item.id}`"
          variant="card"
          class="request-card"
        >
          <div class="request-row">
            <div class="request-main">
              <div class="request-title-row">
                <span class="req-num">{{ item.request_number }}</span>
                <span class="status-pill" :class="`status-${item.status}`">{{ statusLabel(item.status) }}</span>
                <span class="type-pill">{{ item.report_type === 'sales' ? 'Sales' : 'Purchases' }} · {{ item.report_year }}</span>
              </div>
              <p class="request-meta">
                Quarters: <strong>{{ (item.quarters || []).join(', ') }}</strong>
                · {{ (item.pharmacies || []).length }} {{ (item.pharmacies || []).length === 1 ? 'pharmacy' : 'pharmacies' }}
                · Submitted {{ formatDate(item.created_at) }}
              </p>
              <p v-if="item.status === 'rejected' && item.rejection_reason" class="rejection-text">
                Reason: {{ item.rejection_reason }}
              </p>
            </div>
            <div class="request-action">
              <Button size="sm" variant="glass" @click="navigateTo('/dataconsumer/requests')">
                Details
              </Button>
            </div>
          </div>
        </Glass>

        <div v-if="requests.length > visibleCount" class="view-all-row">
          <Button size="sm" variant="glass" @click="navigateTo('/dataconsumer/requests')">
            View all {{ requests.length }} requests
            <template #trailing-icon><ArrowRightIcon /></template>
          </Button>
        </div>
      </div>
    </section>

    <!-- Secondary: Start a New Report Request -->
    <section class="reports-section">
      <h2 class="reports-heading">Explore &amp; Request Reports</h2>
      <div class="cards-grid">
        <Glass
          variant="card"
          interactive
          class="portal-card"
          @click="navigateTo('/dataconsumer/sales-reports')"
        >
          <div class="card-top">
            <div class="card-icon sales">
              <ChartBarIcon class="w-6 h-6" />
            </div>
            <h3>Sales Reports</h3>
          </div>
          <p>
            Browse quarterly pharmacy sales counts, bulk-select qualifying pharmacies, and submit a new data request.
          </p>
          <div class="card-action">
            <span>Open Sales Reports</span>
            <ArrowRightIcon class="w-4 h-4" />
          </div>
        </Glass>

        <Glass
          variant="card"
          interactive
          class="portal-card"
          @click="navigateTo('/dataconsumer/purchase-reports')"
        >
          <div class="card-top">
            <div class="card-icon purchases">
              <DocumentChartBarIcon class="w-6 h-6" />
            </div>
            <h3>Purchase Reports</h3>
          </div>
          <p>
            Browse quarterly pharmacy purchase counts, bulk-select qualifying pharmacies, and submit a new data request.
          </p>
          <div class="card-action">
            <span>Open Purchase Reports</span>
            <ArrowRightIcon class="w-4 h-4" />
          </div>
        </Glass>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ChartBarIcon,
  DocumentChartBarIcon,
  InboxArrowDownIcon,
} from '@heroicons/vue/24/outline';
import { Button, Glass, Progress, Spinner } from 'glisse-vue';
import type { DownloadProgress } from '~/composables/useApi';
import { useDataConsumerStore } from '~/stores/dataConsumer';
import { useApi } from '~/composables/useApi';
import { createDataRequestsService, type DataRequestRow } from '~/services/dataRequests';

definePageMeta({
  middleware: 'data-consumer-auth',
  layout: 'dataconsumer',
});

const authStore = useDataConsumerStore();
const displayName = computed(() => {
  const user = authStore.admin;
  if (!user) return 'Partner';
  const full = [user.fname, user.lname].filter(Boolean).join(' ').trim();
  return full || user.username || 'Partner';
});
const requestsService = createDataRequestsService(useApi());

const loading = ref(true);
const error = ref('');
const requests = ref<DataRequestRow[]>([]);
const downloadingKey = ref<string | null>(null);
const downloadProgress = ref<DownloadProgress | null>(null);
const MAX_OTHER_VISIBLE = 5;

const readyRequests = computed(() => requests.value.filter((r) => r.status === 'ready'));
const otherRecentRequests = computed(() =>
  requests.value.filter((r) => r.status !== 'ready').slice(0, MAX_OTHER_VISIBLE)
);
const visibleCount = computed(() => readyRequests.value.length + otherRecentRequests.value.length);

const statusLabel = (status: DataRequestRow['status']) => {
  switch (status) {
    case 'pending': return 'Pending Review';
    case 'in_progress': return 'Preparing Data';
    case 'ready': return 'Ready to Download';
    case 'rejected': return 'Rejected';
    default: return status;
  }
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatSize = (bytes?: number | null) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const fetchRequests = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await requestsService.listRequests();
    if (res.success && Array.isArray(res.data)) {
      requests.value = res.data;
    } else {
      error.value = 'Unable to load your data requests.';
    }
  } catch (err: any) {
    error.value = err?.data?.message || err?.message || 'Unable to load your data requests.';
  } finally {
    loading.value = false;
  }
};

const handleDownload = async (item: DataRequestRow, kind: 'raw' | 'summary' | 'locations' = 'raw') => {
  const fileMeta = {
    raw: { name: item.file_name, size: item.file_size },
    summary: { name: item.summary_file_name, size: item.summary_file_size },
    locations: { name: item.locations_file_name, size: item.locations_file_size },
  }[kind];
  downloadingKey.value = `${item.id}-${kind}`;
  downloadProgress.value = {
    loaded: 0,
    total: fileMeta.size ?? null,
    percent: 0,
  };
  error.value = '';
  try {
    await requestsService.downloadRequest(item.id, fileMeta.name, kind, (progress) => {
      downloadProgress.value = progress;
    }, fileMeta.size);
  } catch (err: any) {
    error.value = err?.data?.message || err?.message || 'Failed to download dataset.';
  } finally {
    downloadingKey.value = null;
    downloadProgress.value = null;
  }
};

onMounted(fetchRequests);
</script>

<style scoped>
.dashboard-container {
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  flex-wrap: wrap;
}

.page-header h1 {
  font-size: 1.75rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.subtitle {
  color: var(--text-secondary);
  font-size: 0.9375rem;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}

.requests-section {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}

.section-heading h2 {
  font-size: 1.125rem;
  font-weight: 650;
  color: var(--text-primary);
}

.section-sub {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  margin-top: 0.125rem;
}

.state-card,
.empty-card {
  padding: 2rem 1.5rem;
}

.state-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  color: var(--text-secondary);
  text-align: center;
}

.error-text {
  color: #dc2626;
  font-size: 0.875rem;
}

.empty-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1rem;
  max-width: 520px;
  margin: 0 auto;
}

.empty-icon-wrap {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  background: rgba(91, 75, 216, 0.12);
  color: var(--accent-primary, #5b4bd8);
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-icon {
  width: 28px;
  height: 28px;
}

.empty-copy h3 {
  font-size: 1.125rem;
  font-weight: 650;
  color: var(--text-primary);
  margin-bottom: 0.375rem;
}

.empty-copy p {
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--text-secondary);
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.625rem;
}

.requests-stack {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.request-card {
  padding: 1rem 1.25rem;
}

.request-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.request-main {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  flex: 1 1 260px;
}

.request-title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.req-num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-primary);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
}

.status-pending {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

.status-in_progress {
  background: rgba(59, 130, 246, 0.16);
  color: #1d4ed8;
}

.status-ready {
  background: rgba(22, 163, 74, 0.16);
  color: #15803d;
}

.status-rejected {
  background: rgba(220, 38, 38, 0.15);
  color: #b91c1c;
}

.type-pill {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.request-meta {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

.request-submeta {
  font-size: 0.75rem;
  color: #15803d;
  font-weight: 500;
}

.rejection-text {
  font-size: 0.8125rem;
  color: #b91c1c;
}

.request-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.download-progress-wrap {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(148, 163, 184, 0.25);
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.download-progress-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.view-all-row {
  display: flex;
  justify-content: flex-end;
}

.reports-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.reports-heading {
  font-size: 1rem;
  font-weight: 650;
  color: var(--text-primary);
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1rem;
}

.portal-card {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  cursor: pointer;
}

.card-top {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.card-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.card-icon.sales {
  background: rgba(59, 130, 246, 0.14);
  color: #2563eb;
}

.card-icon.purchases {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.portal-card h3 {
  font-size: 1.0625rem;
  font-weight: 650;
  color: var(--text-primary);
}

.portal-card p {
  font-size: 0.84375rem;
  color: var(--text-secondary);
  line-height: 1.5;
  flex: 1;
}

.card-action {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.84375rem;
  font-weight: 600;
  color: var(--accent-primary, #5b4bd8);
  margin-top: 0.25rem;
}

.w-6 { width: 1.5rem; }
.h-6 { height: 1.5rem; }
.w-4 { width: 1rem; }
.h-4 { height: 1rem; }
</style>
