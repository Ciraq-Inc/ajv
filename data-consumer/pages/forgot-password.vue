<template>
  <main class="dc-auth-shell">
    <Glass class="dc-auth-card" variant="regular">
      <img src="/rig-mark.svg" alt="Rigel" class="dc-brand-logo" />
      <p class="dc-eyebrow">MEDSGH ANALYTICS</p>
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">Forgot your password?</h1>
      <p class="mt-2 text-sm leading-6 text-slate-600">
        Enter your username or email and we’ll send password reset instructions if an account matches.
      </p>

      <form class="mt-5" @submit.prevent="submit">
        <label for="identifier" class="dc-field-label">Username or email</label>
        <Input
          id="identifier"
          v-model="identifier"
          size="lg"
          autocomplete="username"
          placeholder="Username or email address"
          :disabled="store.isLoading || sent"
          class="dc-full-width"
          required
        />

        <p
          v-if="message"
          :class="sent ? 'dc-success-text' : 'dc-error-text'"
          :role="sent ? 'status' : 'alert'"
        >
          {{ message }}
        </p>

        <div class="mt-6">
          <Button
            type="submit"
            variant="filled"
            size="lg"
            :loading="store.isLoading"
            :disabled="store.isLoading || sent"
            class="dc-full-width"
          >
            {{ store.isLoading ? 'Sending…' : sent ? 'Instructions requested' : 'Send reset instructions' }}
          </Button>
        </div>
      </form>

      <div class="mt-5 text-center">
        <NuxtLink to="/login" class="text-sm font-medium text-indigo-700 hover:underline">
          Back to sign in
        </NuxtLink>
      </div>
    </Glass>
  </main>
</template>

<script setup lang="ts">
import { Button, Glass, Input } from 'glisse-vue';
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
