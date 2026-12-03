<template>
  <div class="grid place-items-center min-h-[60vh] py-10">
    <Glass class="dc-coming-card" variant="regular">
      <div class="dc-coming-icon">
        <DocumentChartBarIcon class="w-8 h-8" />
      </div>
      <h1 class="mt-4 text-2xl font-bold text-slate-900 m-0">Purchase Reports</h1>
      <p class="mt-2 text-sm text-slate-600 max-w-sm">
        Quarterly purchase analytics are coming soon. In the meantime, you can explore quarterly sales reports.
      </p>
      <div class="mt-6 flex justify-center gap-3">
        <Button variant="filled" @click="navigateTo('/dataconsumer/sales-reports')">
          Open Sales Reports
        </Button>
        <Button @click="navigateTo('/dataconsumer/dashboard')">
          Dashboard
        </Button>
      </div>
    </Glass>
  </div>
</template>

<script setup lang="ts">
import { DocumentChartBarIcon } from '@heroicons/vue/24/outline';
import { Button, Glass } from 'glisse-vue';

definePageMeta({
  layout: 'dataconsumer',
  middleware: 'data-consumer-auth',
});
</script>

<style scoped>
.dc-coming-card {
  border-radius: 26px;
  padding: 36px 32px;
  text-align: center;
  max-width: 440px;
}

.dc-coming-icon {
  width: 60px;
  height: 60px;
  margin: 0 auto;
  border-radius: 18px;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
  display: grid;
  place-items: center;
}
</style>
