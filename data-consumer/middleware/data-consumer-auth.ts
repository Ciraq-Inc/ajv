import { useDataConsumerStore } from '~/stores/dataConsumer';

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return;

  const store = useDataConsumerStore();
  if (!store.isAuthenticated && !(await store.restoreSession())) {
    localStorage.setItem('dataConsumerIntendedRoute', to.fullPath);
    return navigateTo('/login');
  }

  if (store.admin?.role !== 'data_consumer') {
    store.logout();
    return navigateTo('/login?error=access-denied');
  }
});
