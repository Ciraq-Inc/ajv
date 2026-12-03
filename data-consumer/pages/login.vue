<template>
  <main class="login-page">
    <section class="login-card">
      <div class="brand-mark">M</div>
      <p class="eyebrow">MEDSGH ANALYTICS</p>
      <h1>Data Consumer Portal</h1>

      <form @submit.prevent="submit">
        <label for="username">Username</label>
        <input id="username" v-model="username" autocomplete="username" required />
        <label for="password">Password</label>
        <input id="password" v-model="password" type="password" autocomplete="current-password" required />

        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="submit" :disabled="store.isLoading">
          {{ store.isLoading ? 'Please wait…' : 'Sign in' }}
        </button>
      </form>
      <NuxtLink class="forgot-link" to="/forgot-password">Forgot your password?</NuxtLink>
      <p class="secure-note">Authorized data consumer accounts only</p>
    </section>
  </main>
</template>

<script setup lang="ts">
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

<style scoped>
.login-page { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: radial-gradient(circle at 20% 15%, #e7eafe 0, transparent 35%), #f6f7fb; font-family: Arial, sans-serif; color: #172033; }
.login-card { width: min(100%, 430px); padding: 40px; border: 1px solid #e5e7ef; border-radius: 18px; background: white; box-shadow: 0 18px 55px #1e2b4d12; }
.brand-mark { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; background: #5b4bd8; color: white; font-size: 24px; font-weight: 700; }
.eyebrow { margin: 24px 0 8px; color: #6156ca; font-size: 11px; font-weight: 700; letter-spacing: .15em; }
h1 { margin: 0; font-size: 26px; letter-spacing: -.03em; }
label { display: block; margin: 17px 0 7px; color: #333c51; font-size: 13px; font-weight: 600; }
input { box-sizing: border-box; width: 100%; height: 46px; padding: 0 12px; border: 1px solid #d5d9e3; border-radius: 8px; font-size: 15px; outline-color: #6a5be0; }
form > button { width: 100%; height: 46px; margin-top: 23px; border: 0; border-radius: 8px; background: #5b4bd8; color: white; font-size: 15px; font-weight: 600; cursor: pointer; }
form > button:disabled { opacity: .65; cursor: wait; }
.error { color: #b42318; font-size: 13px; }
.forgot-link { display: block; margin: 16px auto 0; color: #5b4bd8; font-size: 13px; text-align: center; }
.secure-note { margin: 26px 0 0; color: #8790a3; font-size: 12px; text-align: center; }
@media (max-width: 520px) { .login-card { padding: 28px 22px; } }
</style>
