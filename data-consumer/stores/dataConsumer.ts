import { defineStore } from 'pinia';
import { ApiError, useApi } from '~/composables/useApi';

type User = {
  id?: number | string;
  role?: string;
  fname?: string | null;
  lname?: string | null;
  username?: string | null;
  [key: string]: unknown;
};

type AuthResponse = {
  success?: boolean;
  message?: string;
  mfa_required?: boolean;
  mfa_method?: string;
  challenge_id?: string;
  phone_hint?: string | null;
  data?: { token?: string; refresh_token?: string; admin?: User };
  token?: string;
  refresh_token?: string;
  user?: User;
};

export const useDataConsumerStore = defineStore('dataConsumer', {
  state: () => ({
    admin: null as User | null,
    token: null as string | null,
    isAuthenticated: false,
    isLoading: false,
    challengeId: '',
    mfaMethod: 'sms',
    phoneHint: null as string | null,
  }),
  getters: { getAdmin: (state) => state.admin },
  actions: {
    async login(username: string, password: string) {
      this.isLoading = true;
      try {
        const response = await useApi().post('/api/admin/login', { username, password }) as AuthResponse;
        if (response.mfa_required) {
          this.challengeId = response.challenge_id || '';
          this.mfaMethod = response.mfa_method || 'sms';
          this.phoneHint = response.phone_hint || null;
          return { success: false, mfaRequired: true, message: '' };
        }
        if (!response.success || !response.data?.token) {
          return { success: false, message: response.message || 'Login failed.' };
        }
        this.startSession(response.data.token, response.data.admin, response.data.refresh_token);
        return { success: true, message: '' };
      } catch (error) {
        return { success: false, message: error instanceof Error ? error.message : 'Login failed.' };
      } finally {
        this.isLoading = false;
      }
    },
    async requestPasswordReset(identifier: string) {
      this.isLoading = true;
      try {
        const response = await useApi().post('/api/admin/forgot-password', { identifier }) as AuthResponse;
        return { success: response.success === true, message: response.message || '' };
      } catch (error) {
        return { success: false, message: error instanceof Error ? error.message : 'Could not request a password reset.' };
      } finally {
        this.isLoading = false;
      }
    },
    async resetPassword(token: string, newPassword: string) {
      this.isLoading = true;
      try {
        const response = await useApi().post('/api/admin/reset-password', {
          token,
          new_password: newPassword,
        }) as AuthResponse;
        return { success: response.success === true, message: response.message || '' };
      } catch (error) {
        return { success: false, message: error instanceof Error ? error.message : 'Could not reset the password.' };
      } finally {
        this.isLoading = false;
      }
    },
    async verifyMfa(code: string) {
      this.isLoading = true;
      try {
        const isTotp = this.mfaMethod === 'totp';
        const response = await useApi().post(
          isTotp ? '/api/auth/mfa/totp/verify' : '/api/auth/mfa/verify',
          isTotp ? { challenge_id: this.challengeId, code } : { challenge_id: this.challengeId, code },
        ) as AuthResponse;
        const token = response.token || response.data?.token;
        if (!response.success || !token) return { success: false, message: response.message || 'Verification failed.' };
        this.startSession(token, response.user || response.data?.admin, response.refresh_token || response.data?.refresh_token);
        return { success: true, message: '' };
      } catch (error) {
        return { success: false, message: error instanceof Error ? error.message : 'Verification failed.' };
      } finally {
        this.isLoading = false;
      }
    },
    async getWebAuthnOptions(username: string) {
      return await useApi().post('/api/auth/webauthn/authenticate/options', { username }) as AuthResponse & { options?: Record<string, any> };
    },
    async verifyWebAuthn(challengeId: string, assertion: unknown) {
      const response = await useApi().post('/api/auth/webauthn/authenticate/verify', {
        challenge_id: challengeId,
        assertion_response: assertion,
      }) as AuthResponse;
      const token = response.token || response.data?.token;
      if (!response.success || !token) return { success: false, message: response.message || 'Passkey verification failed.' };
      this.startSession(token, response.user || response.data?.admin, response.refresh_token || response.data?.refresh_token);
      return { success: true, message: '' };
    },
    startSession(token: string, user?: User, refreshToken?: string) {
      this.token = token;
      this.admin = user || null;
      this.isAuthenticated = true;
      localStorage.setItem('dataConsumerToken', token);
      if (user) localStorage.setItem('dataConsumerUser', JSON.stringify(user));
      if (refreshToken) localStorage.setItem('dataConsumerRefreshToken', refreshToken);
    },
    async restoreSession() {
      const token = localStorage.getItem('dataConsumerToken');
      if (!token) return false;
      this.token = token;
      try {
        const response = await useApi().get('/api/admin/profile') as { success?: boolean; data?: User };
        const user = response.data;
        if (!response.success || user?.role !== 'data_consumer') throw new ApiError('Access denied.', 403);
        this.admin = user;
        this.isAuthenticated = true;
        localStorage.setItem('dataConsumerUser', JSON.stringify(user));
        return true;
      } catch {
        this.logout();
        return false;
      }
    },
    logout() {
      this.admin = null;
      this.token = null;
      this.isAuthenticated = false;
      localStorage.removeItem('dataConsumerToken');
      localStorage.removeItem('dataConsumerUser');
      localStorage.removeItem('dataConsumerRefreshToken');
    },
  },
});
