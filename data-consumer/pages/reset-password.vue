<template>
  <main class="dc-auth-shell">
    <Glass class="dc-auth-card" variant="regular">
      <img src="/rig-mark.svg" alt="Rigel" class="dc-brand-logo" />
      <p class="dc-eyebrow">MEDSGH ANALYTICS</p>

      <template v-if="state === 'done'">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">Password updated</h1>
        <p class="mt-2 text-sm leading-6 text-slate-600">
          You can now sign in with your new password. Any other devices have been signed out.
        </p>
        <div class="mt-6">
          <Button variant="filled" size="lg" class="dc-full-width" @click="navigateTo('/login')">
            Go to sign in
          </Button>
        </div>
      </template>

      <template v-else-if="state === 'invalid'">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">This link can’t be used</h1>
        <p class="dc-error-text" role="alert">{{ errorMessage }}</p>
        <div class="mt-6">
          <Button variant="filled" size="lg" class="dc-full-width" @click="navigateTo('/forgot-password')">
            Request a new reset link
          </Button>
        </div>
      </template>

      <form v-else class="mt-1" @submit.prevent="submit">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">Choose a new password</h1>
        <p class="mt-2 text-sm leading-6 text-slate-600">Use a strong password you haven’t used before.</p>

        <label for="new-password" class="dc-field-label">New password</label>
        <Input
          id="new-password"
          v-model="newPassword"
          type="password"
          size="lg"
          autocomplete="new-password"
          placeholder="••••••••"
          :disabled="store.isLoading"
          class="dc-full-width"
          required
        />

        <label for="confirm-password" class="dc-field-label">Confirm new password</label>
        <Input
          id="confirm-password"
          v-model="confirmPassword"
          type="password"
          size="lg"
          autocomplete="new-password"
          placeholder="••••••••"
          :disabled="store.isLoading"
          class="dc-full-width"
          required
        />

        <p v-if="errorMessage" class="dc-error-text" role="alert">{{ errorMessage }}</p>

        <div class="mt-6">
          <Button
            type="submit"
            variant="filled"
            size="lg"
            :loading="store.isLoading"
            :disabled="store.isLoading"
            class="dc-full-width"
          >
            {{ store.isLoading ? 'Saving…' : 'Save new password' }}
          </Button>
        </div>
      </form>
    </Glass>
  </main>
</template>

<script setup lang="ts">
import { Button, Glass, Input } from 'glisse-vue';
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
