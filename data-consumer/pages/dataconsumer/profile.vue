<template>
  <div class="max-w-2xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 m-0">My Profile</h1>
      <p class="mt-1 text-sm text-slate-600">Your data consumer account details</p>
    </div>

    <Glass class="dc-profile-hero" variant="regular" tint="rgba(91, 75, 216, 0.1)">
      <div class="flex flex-col sm:flex-row items-center gap-5">
        <div class="dc-profile-avatar">
          <span>{{ adminInitials }}</span>
        </div>
        <div class="text-center sm:text-left min-w-0 flex-1">
          <h2 class="text-xl font-bold text-slate-900 m-0">{{ adminName }}</h2>
          <p v-if="admin.username" class="mt-0.5 text-sm text-slate-600 m-0">@{{ admin.username }}</p>
          <p v-if="admin.email" class="mt-1 text-sm text-slate-600 m-0">{{ admin.email }}</p>
          <span class="dc-role-pill mt-2.5 inline-block">Data Consumer</span>
        </div>
      </div>
    </Glass>

    <Glass class="dc-session-card" variant="regular">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 class="text-base font-semibold text-slate-900 m-0">Session</h3>
          <p class="mt-1 text-sm text-slate-600 m-0">Sign out of your account on this browser.</p>
        </div>
        <Button variant="filled" destructive @click="confirmLogoutOpen = true">
          <template #icon>
            <ArrowRightOnRectangleIcon class="w-4 h-4" />
          </template>
          Sign out
        </Button>
      </div>
    </Glass>

    <Dialog
      v-model:open="confirmLogoutOpen"
      title="Sign out?"
      description="You will need to sign in again to access your analytics reports."
    >
      <template #actions>
        <Button @click="confirmLogoutOpen = false">Cancel</Button>
        <Button variant="filled" destructive @click="handleLogout">Sign out</Button>
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowRightOnRectangleIcon } from '@heroicons/vue/24/outline';
import { Button, Dialog, Glass } from 'glisse-vue';
import { useDataConsumerStore } from '~/stores/dataConsumer';

definePageMeta({
  layout: 'dataconsumer',
  middleware: 'data-consumer-auth',
});

const store = useDataConsumerStore();
const confirmLogoutOpen = ref(false);

const admin = computed(() => store.getAdmin ?? {});

const adminName = computed<string>(() => {
  const data = admin.value;
  if (data.fname || data.lname) {
    return `${data.fname || ''} ${data.lname || ''}`.trim();
  }
  return data.username ?? 'User';
});

const adminInitials = computed<string>(() => {
  const data = admin.value;
  if (data.fname && data.lname) {
    return `${data.fname.charAt(0)}${data.lname.charAt(0)}`.toUpperCase();
  }
  return data.username?.substring(0, 2).toUpperCase() ?? 'DC';
});

const handleLogout = async (): Promise<void> => {
  confirmLogoutOpen.value = false;
  store.logout();
  await navigateTo('/login');
};
</script>

<style scoped>
.dc-profile-hero {
  border-radius: 24px;
  padding: 28px;
}

.dc-profile-avatar {
  width: 72px;
  height: 72px;
  border-radius: 9999px;
  background: linear-gradient(135deg, #5b4bd8 0%, #7c3aed 100%);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 26px;
  font-weight: 700;
  flex-shrink: 0;
  box-shadow: 0 10px 24px rgba(91, 75, 216, 0.24);
}

.dc-role-pill {
  padding: 4px 12px;
  border-radius: 9999px;
  background: rgba(91, 75, 216, 0.14);
  color: #4f3cc9;
  font-size: 12px;
  font-weight: 600;
}

.dc-session-card {
  border-radius: 22px;
  padding: 22px 24px;
}
</style>
