<template>
  <main class="min-h-screen grid place-items-center bg-slate-50 p-6 text-slate-800">
    <section class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
      <div class="mb-6 grid h-12 w-12 place-items-center rounded-xl bg-violet-700 text-2xl font-bold text-white" aria-hidden="true">M</div>
      <p class="mb-2 text-xs font-bold tracking-[0.15em] text-violet-700">MEDSGH ANALYTICS</p>
      <h1 class="text-2xl font-semibold">Forgot your password?</h1>
      <p class="mt-2 text-sm leading-6 text-slate-600">Enter your username or email and we’ll send password reset instructions if an account matches.</p>

      <form class="mt-6" @submit.prevent="submit">
        <label for="identifier" class="mb-2 block text-sm font-medium">Username or email</label>
        <input
          id="identifier"
          v-model="identifier"
          type="text"
          autocomplete="username"
          required
          :disabled="store.isLoading || sent"
          class="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-600/20 disabled:bg-slate-100"
        >
        <p v-if="message" class="mt-3 text-sm" :class="sent ? 'text-emerald-700' : 'text-red-700'" :role="sent ? 'status' : 'alert'">{{ message }}</p>
        <button
          type="submit"
          :disabled="store.isLoading || sent"
          class="mt-5 h-11 w-full rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-wait disabled:opacity-60"
        >
          {{ store.isLoading ? 'Sending…' : sent ? 'Instructions requested' : 'Send reset instructions' }}
        </button>
      </form>

      <NuxtLink to="/login" class="mt-5 block text-center text-sm font-medium text-violet-700 hover:underline">Back to sign in</NuxtLink>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useDataConsumerStore } from '~/stores/dataConsumer';

const store = useDataConsumerStore();
const identifier = ref('');
const message = ref('');
const sent = ref(false);

const submit = async () => {
  message.value = '';
  const result = await store.requestPasswordReset(identifier.value.trim());
  if (result.success) {
    sent.value = true;
    message.value = 'If an account exists with that username or email, reset instructions have been sent.';
  } else {
    message.value = result.message || 'We could not request a password reset. Please try again.';
  }
};
</script>
