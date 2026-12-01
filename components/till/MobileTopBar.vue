<script setup lang="ts">
// Mobile-only (Cloud Till): the page's top bar as one strip of glass, with the brand and the catalogue sync button.
import { Button, Glass } from 'glisse-vue'
import logo from '~/assets/images/rigellogo.png'

defineProps<{
  title: string
  subtitle?: string
  syncLabel: string
  syncState: 'ok' | 'warn' | 'error'
  busy: boolean
}>()
const emit = defineEmits<{ sync: [] }>()
</script>

<template>
  <div class="till-top" data-theme="light">
    <Glass class="till-top-glass">
      <div class="till-top-brand">
        <img class="till-top-mark" :src="logo" alt="RigelOS" />
        <div>
          <b>{{ title }}</b>
          <small v-if="subtitle">{{ subtitle }}</small>
        </div>
      </div>
      <Button size="sm" class="till-top-sync" :data-state="syncState" :loading="busy" aria-label="Refresh synced RigelOS catalogue" @click="emit('sync')">
        <i class="till-top-dot" aria-hidden="true" />{{ syncLabel }}
      </Button>
    </Glass>
  </div>
</template>

<style scoped>
.till-top { --lg-fill: #54205f; color: #172033; }
.till-top-glass { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; padding: 0.45rem 0.5rem 0.45rem 0.9rem; border-radius: 999px; }
.till-top-brand { display: flex; align-items: center; gap: 0.55rem; min-width: 0; }
.till-top-brand > div { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }
.till-top-brand b { font-size: 0.95rem; }
.till-top-brand small { font-size: 0.7rem; color: #64748b; max-width: 9.5rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.till-top-mark { height: 28px; width: auto; object-fit: contain; flex: none; }
.till-top-sync { flex: none; white-space: nowrap; font-size: 0.75rem; }
.till-top-dot { display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.2); }
.till-top-sync[data-state='warn'] .till-top-dot { background: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.22); }
.till-top-sync[data-state='error'] .till-top-dot { background: #e11d48; box-shadow: 0 0 0 3px rgba(225, 29, 72, 0.2); }
@media print { .till-top { display: none; } }
</style>
