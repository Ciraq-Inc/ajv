<template>
  <main class="login-page">
    <section class="login-card">
      <div class="brand-mark">M</div>
      <p class="eyebrow">MEDSGH ANALYTICS</p>
      <h1>{{ needsMfa ? 'Verify your identity' : 'Data Consumer Portal' }}</h1>
      <p class="intro">
        {{ needsMfa ? mfaDescription : 'Sign in to view pharmacy sales and purchase reports.' }}
      </p>

      <form @submit.prevent="submit">
        <template v-if="!needsMfa">
          <label for="username">Username or email</label>
          <input id="username" v-model="username" autocomplete="username" required />
          <label for="password">Password</label>
          <input id="password" v-model="password" type="password" autocomplete="current-password" required />
        </template>
        <template v-else>
          <template v-if="store.mfaMethod !== 'webauthn'">
            <label for="code">{{ store.mfaMethod === 'totp' ? 'Authenticator code' : 'Verification code' }}</label>
            <input id="code" v-model="code" inputmode="numeric" autocomplete="one-time-code" required />
          </template>
        </template>

        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="submit" :disabled="store.isLoading">
          {{ store.isLoading ? 'Please wait…' : needsMfa ? (store.mfaMethod === 'webauthn' ? 'Use passkey' : 'Verify and sign in') : 'Sign in' }}
        </button>
      </form>
      <button v-if="needsMfa" class="back-link" type="button" @click="resetMfa">Use a different account</button>
      <a v-if="!needsMfa" class="forgot-link" href="https://medsgh.com/admin/login">Forgot your password?</a>
      <p class="secure-note">Authorized data consumer accounts only</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useDataConsumerStore } from '~/stores/dataConsumer';

const store = useDataConsumerStore();
const username = ref('');
const password = ref('');
const code = ref('');
const error = ref('');
const needsMfa = ref(false);
const route = useRoute();

const mfaDescription = computed(() => store.mfaMethod === 'webauthn'
  ? 'Use your registered passkey to continue.' : store.mfaMethod === 'totp'
  ? 'Enter the code from your authenticator app.'
  : store.phoneHint ? `Enter the code sent to ${store.phoneHint}.` : 'Enter the verification code sent to you.');

onMounted(async () => {
  if (await store.restoreSession()) await navigateTo('/dataconsumer/dashboard');
  if (route.query.error === 'access-denied') error.value = 'This account cannot access the data consumer portal.';
});

const submit = async () => {
  error.value = '';
  let result: { success: boolean; message: string; mfaRequired?: boolean };
  try {
    result = needsMfa.value
      ? store.mfaMethod === 'webauthn' ? await signInWithPasskey() : await store.verifyMfa(code.value)
      : await store.login(username.value, password.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Sign in failed. Please try again.';
    return;
  }
  if (!result.success && 'mfaRequired' in result && result.mfaRequired) {
    needsMfa.value = true;
    return;
  }
  if (!result.success) {
    error.value = result.message || 'Sign in failed. Check your details and try again.';
    return;
  }
  if (store.admin?.role !== 'data_consumer') {
    store.logout();
    error.value = 'This account cannot access the data consumer portal.';
    needsMfa.value = false;
    return;
  }
  const destination = localStorage.getItem('dataConsumerIntendedRoute') || '/dataconsumer/dashboard';
  localStorage.removeItem('dataConsumerIntendedRoute');
  await navigateTo(destination);
};

const signInWithPasskey = async () => {
  if (!username.value) return { success: false, message: 'Username is required to start passkey sign-in.' };
  const challenge = await store.getWebAuthnOptions(username.value);
  const challengeId = challenge.challenge_id || (challenge as any).data?.challenge_id || '';
  const options = challenge.options || (challenge as any).data?.options;
  if (!challenge.success || !challengeId || !options) return { success: false, message: challenge.message || 'Could not start passkey sign-in.' };

  try {
    const credential = await navigator.credentials.get({ publicKey: {
      ...options,
      challenge: base64UrlToBuffer(options.challenge),
      allowCredentials: (options.allowCredentials || []).map((item: any) => ({ ...item, id: base64UrlToBuffer(item.id), type: 'public-key' as const })),
    } }) as PublicKeyCredential | null;
    if (!credential) return { success: false, message: 'No passkey was returned.' };
    const response = credential.response as AuthenticatorAssertionResponse;
    return await store.verifyWebAuthn(challengeId, {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      response: {
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        authenticatorData: bufferToBase64Url(response.authenticatorData),
        signature: bufferToBase64Url(response.signature),
        userHandle: response.userHandle ? bufferToBase64Url(response.userHandle) : null,
      },
    });
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : 'Passkey authentication failed.' };
  }
};

const base64UrlToBuffer = (value: string): ArrayBuffer => {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0)).buffer;
};

const bufferToBase64Url = (value: ArrayBuffer | ArrayBufferView): string => {
  const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const resetMfa = () => {
  needsMfa.value = false;
  code.value = '';
  error.value = '';
};
</script>

<style scoped>
.login-page { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: radial-gradient(circle at 20% 15%, #e7eafe 0, transparent 35%), #f6f7fb; font-family: Arial, sans-serif; color: #172033; }
.login-card { width: min(100%, 430px); padding: 40px; border: 1px solid #e5e7ef; border-radius: 18px; background: white; box-shadow: 0 18px 55px #1e2b4d12; }
.brand-mark { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; background: #5b4bd8; color: white; font-size: 24px; font-weight: 700; }
.eyebrow { margin: 24px 0 8px; color: #6156ca; font-size: 11px; font-weight: 700; letter-spacing: .15em; }
h1 { margin: 0; font-size: 26px; letter-spacing: -.03em; }
.intro { margin: 10px 0 28px; color: #687187; line-height: 1.5; }
label { display: block; margin: 17px 0 7px; color: #333c51; font-size: 13px; font-weight: 600; }
input { box-sizing: border-box; width: 100%; height: 46px; padding: 0 12px; border: 1px solid #d5d9e3; border-radius: 8px; font-size: 15px; outline-color: #6a5be0; }
form > button { width: 100%; height: 46px; margin-top: 23px; border: 0; border-radius: 8px; background: #5b4bd8; color: white; font-size: 15px; font-weight: 600; cursor: pointer; }
form > button:disabled { opacity: .65; cursor: wait; }
.error { color: #b42318; font-size: 13px; }
.back-link { display: block; margin: 18px auto 0; border: 0; background: transparent; color: #5b4bd8; cursor: pointer; }
.forgot-link { display: block; margin: 16px auto 0; color: #5b4bd8; font-size: 13px; text-align: center; }
.secure-note { margin: 26px 0 0; color: #8790a3; font-size: 12px; text-align: center; }
@media (max-width: 520px) { .login-card { padding: 28px 22px; } }
</style>
