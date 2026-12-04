<template>
  <main class="dc-auth-shell">
    <Glass class="dc-auth-card" variant="regular">
      <img src="/rig-mark.svg" alt="Rigel" class="dc-brand-logo" />
      <p class="dc-eyebrow">MEDSGH ANALYTICS</p>
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">Data Consumer Portal</h1>
      <p class="mt-1.5 text-sm text-slate-600">Sign in to view your quarterly pharmacy analytics.</p>

      <form class="mt-5" @submit.prevent="submit">
        <label for="username" class="dc-field-label">Username</label>
        <Input
          id="username"
          v-model="username"
          size="lg"
          autocomplete="username"
          placeholder="Enter your username"
          class="dc-full-width"
          required
        />

        <label for="password" class="dc-field-label">Password</label>
        <Input
          id="password"
          v-model="password"
          type="password"
          size="lg"
          autocomplete="current-password"
          placeholder="••••••••"
          class="dc-full-width"
          required
        />

        <p v-if="error" class="dc-error-text" role="alert">{{ error }}</p>

        <div class="mt-6">
          <Button
            type="submit"
            variant="filled"
            size="lg"
            :loading="store.isLoading"
            :disabled="store.isLoading"
            class="dc-full-width"
          >
            {{ store.isLoading ? 'Signing in…' : 'Sign in' }}
          </Button>
        </div>
      </form>

      <div class="mt-5 text-center">
        <NuxtLink class="text-sm font-medium text-indigo-700 hover:underline" to="/forgot-password">
          Forgot your password?
        </NuxtLink>
      </div>
      <p class="mt-6 text-center text-xs text-slate-500">Authorized data consumer accounts only</p>
    </Glass>
  </main>
</template>

<script setup lang="ts">
import { Button, Glass, Input } from 'glisse-vue';
import { useDataConsumerStore } from '~/stores/dataConsumer';

const store = useDataConsumerStore();
const username = ref('');
const password = ref('');
const error = ref('');
const route = useRoute();

onMounted(async () => {
  if (await store.restoreSession()) await navigateTo('/dataconsumer/dashboard');
  if (route.query.error === 'access-denied') error.value = 'This account cannot access the data consumer portal.';
});

const submit = async () => {
  error.value = '';
  let result: { success: boolean; message: string };
  try {
    result = await store.login(username.value, password.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Sign in failed. Please try again.';
    return;
  }
  if (!result.success) {
    error.value = result.message || 'Sign in failed. Check your details and try again.';
    return;
  }
  const destination = localStorage.getItem('dataConsumerIntendedRoute') || '/dataconsumer/dashboard';
  localStorage.removeItem('dataConsumerIntendedRoute');
  await navigateTo(destination);
};
</script>
