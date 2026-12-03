<script setup lang="ts">
import { useDataConsumerStore } from '~/stores/dataConsumer';

const store = useDataConsumerStore();
onMounted(async () => {
  if (await store.restoreSession()) await navigateTo('/dataconsumer/dashboard');
  else await navigateTo('/login');
});
</script>

<template><main class="min-h-screen bg-slate-50" /></template>
