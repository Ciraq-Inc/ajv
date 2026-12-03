<template>
  <main class="min-h-screen grid place-items-center bg-slate-50 p-6 text-slate-800">
    <section class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
      <div class="mb-6 grid h-12 w-12 place-items-center rounded-xl bg-violet-700 text-2xl font-bold text-white" aria-hidden="true">M</div>
      <p class="mb-2 text-xs font-bold tracking-[0.15em] text-violet-700">MEDSGH ANALYTICS</p>

      <template v-if="state === 'done'">
        <h1 class="text-2xl font-semibold">Password updated</h1>
        <p class="mt-2 text-sm leading-6 text-slate-600">You can now sign in with your new password. Any other devices have been signed out.</p>
        <NuxtLink to="/login" class="mt-6 block h-11 rounded-lg bg-violet-700 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-violet-800">Go to sign in</NuxtLink>
      </template>

      <template v-else-if="state === 'invalid'">
        <h1 class="text-2xl font-semibold">This link can’t be used</h1>
        <p class="mt-2 text-sm leading-6 text-red-700" role="alert">{{ errorMessage }}</p>
        <NuxtLink to="/forgot-password" class="mt-6 block h-11 rounded-lg bg-violet-700 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-violet-800">Request a new reset link</NuxtLink>
      </template>

      <form v-else class="mt-2" @submit.prevent="submit">
        <h1 class="text-2xl font-semibold">Choose a new password</h1>
        <p class="mt-2 text-sm leading-6 text-slate-600">Use a strong password you haven’t used before.</p>
        <label for="new-password" class="mb-2 mt-6 block text-sm font-medium">New password</label>
        <input
          id="new-password"
          v-model="newPassword"
          type="password"
          autocomplete="new-password"
          required
          :disabled="store.isLoading"
          class="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-600/20 disabled:bg-slate-100"
        >
        <label for="confirm-password" class="mb-2 mt-4 block text-sm font-medium">Confirm new password</label>
        <input
          id="confirm-password"
          v-model="confirmPassword"
          type="password"
          autocomplete="new-password"
          required
          :disabled="store.isLoading"
          class="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-600/20 disabled:bg-slate-100"
        >
        <p v-if="errorMessage" class="mt-3 text-sm text-red-700" role="alert">{{ errorMessage }}</p>
        <button type="submit" :disabled="store.isLoading" class="mt-5 h-11 w-full rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-wait disabled:opacity-60">
          {{ store.isLoading ? 'Saving…' : 'Save new password' }}
        </button>
      </form>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useDataConsumerStore } from '~/stores/dataConsumer';

definePageMeta({
  layout: false,
  middleware: [],
});
useHead({
  title: 'Reset your data portal password',
  meta: [
    { name: 'robots', content: 'noindex' },
    { name: 'referrer', content: 'no-referrer' },
  ],
});

const store = useDataConsumerStore();
const state = ref<'form' | 'invalid' | 'done'>('form');
const newPassword = ref('');
const confirmPassword = ref('');
const errorMessage = ref('');
let token: string | null = null;

onMounted(() => {
  const match = window.location.hash.match(/^#token=([A-Za-z0-9_-]{20,128})$/);
  token = match?.[1] || null;
  if (window.location.hash) history.replaceState(history.state, '', window.location.pathname + window.location.search);
  if (!token) {
    state.value = 'invalid';
    errorMessage.value = 'This link is incomplete or invalid. Open the link from your email again, or request a new one.';
  }
});

const submit = async () => {
  errorMessage.value = '';
  if (!token) {
    state.value = 'invalid';
    errorMessage.value = 'This link is incomplete or invalid. Request a new reset link to continue.';
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    errorMessage.value = 'The two passwords do not match.';
    return;
  }

  const result = await store.resetPassword(token, newPassword.value);
  if (result.success) {
    token = null;
    newPassword.value = '';
    confirmPassword.value = '';
    state.value = 'done';
    return;
  }

  errorMessage.value = result.message || 'We could not reset your password. Please try again.';
  if (/invalid or expired reset token/i.test(errorMessage.value)) {
    token = null;
    state.value = 'invalid';
  }
};
</script>
