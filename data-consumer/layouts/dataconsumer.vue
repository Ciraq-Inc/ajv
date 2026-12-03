<template>
  <div v-if="isReady" class="dc-shell">
    <a href="#main-content" class="sr-only focus:not-sr-only">Skip to main content</a>

    <!-- Floating Glass Sidebar -->
    <aside
      class="dc-sidebar"
      :class="{ 'is-collapsed': !isSidebarExpanded, 'is-open': isSidebarExpanded }"
    >
      <Glass class="dc-sidebar-glass" variant="regular">
        <div class="dc-sidebar-header">
          <div class="dc-logo-wrap">
            <div class="dc-logo-mark" aria-hidden="true">
              <BuildingOfficeIcon class="w-5 h-5" />
            </div>
            <span v-if="isSidebarExpanded" class="dc-logo-text">Rigel Data</span>
          </div>
          <Button
            size="sm"
            :aria-label="isSidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'"
            @click="toggleSidebar"
          >
            <template #icon>
              <ChevronLeftIcon class="w-4 h-4 transition-transform" :class="{ 'rotate-180': !isSidebarExpanded }" />
            </template>
          </Button>
        </div>

        <div class="dc-user-pill">
          <div class="dc-avatar">{{ adminInitials }}</div>
          <div v-if="isSidebarExpanded" class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-slate-900 m-0">{{ adminName }}</p>
            <p class="truncate text-xs text-slate-500 m-0">Data Consumer</p>
          </div>
        </div>

        <nav class="dc-nav">
          <div class="dc-nav-group">
            <p v-if="isSidebarExpanded" class="dc-nav-heading">Analytics</p>

            <NuxtLink to="/dataconsumer/dashboard" class="dc-nav-item" active-class="is-active">
              <HomeIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
              <span v-if="isSidebarExpanded">Dashboard</span>
            </NuxtLink>

            <NuxtLink to="/dataconsumer/sales-reports" class="dc-nav-item" active-class="is-active">
              <ChartBarIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
              <span v-if="isSidebarExpanded">Sales Reports</span>
            </NuxtLink>

            <NuxtLink to="/dataconsumer/purchase-reports" class="dc-nav-item" active-class="is-active">
              <DocumentChartBarIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
              <span v-if="isSidebarExpanded">Purchase Reports</span>
            </NuxtLink>

            <NuxtLink to="/dataconsumer/requests" class="dc-nav-item" active-class="is-active">
              <InboxArrowDownIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
              <span v-if="isSidebarExpanded">My Requests</span>
            </NuxtLink>
          </div>

          <div class="dc-nav-group dc-nav-footer">
            <p v-if="isSidebarExpanded" class="dc-nav-heading">Account</p>

            <NuxtLink to="/dataconsumer/profile" class="dc-nav-item" active-class="is-active">
              <UserIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
              <span v-if="isSidebarExpanded">Profile</span>
            </NuxtLink>

            <button type="button" class="dc-nav-item dc-logout" @click="confirmLogoutOpen = true">
              <ArrowRightOnRectangleIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
              <span v-if="isSidebarExpanded">Sign out</span>
            </button>
          </div>
        </nav>
      </Glass>
    </aside>

    <!-- Mobile Backdrop -->
    <div
      v-if="isSidebarExpanded"
      class="dc-mobile-overlay"
      @click="isSidebarExpanded = false"
    />

    <!-- Main Column -->
    <div class="dc-main-col" :class="{ 'is-collapsed': !isSidebarExpanded }">
      <header class="dc-topbar-wrap">
        <Glass class="dc-topbar" variant="regular">
          <div class="flex items-center gap-3">
            <Button
              class="dc-mobile-menu-btn"
              size="sm"
              aria-label="Toggle navigation menu"
              @click="isSidebarExpanded = !isSidebarExpanded"
            >
              <template #icon>
                <Bars3Icon class="w-5 h-5" />
              </template>
            </Button>
            <span class="text-lg font-bold tracking-tight text-slate-900">Data Consumer Portal</span>
          </div>
          <div class="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-600">
            <span class="inline-block h-2 w-2 rounded-full bg-emerald-500"></span>
            <span>{{ adminName }}</span>
          </div>
        </Glass>
      </header>

      <main id="main-content" tabindex="-1" class="dc-main-content">
        <div class="dc-content-inner">
          <slot />
        </div>
      </main>
    </div>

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
import { computed, onMounted, ref } from 'vue';
import {
  ArrowRightOnRectangleIcon,
  Bars3Icon,
  BuildingOfficeIcon,
  ChartBarIcon,
  ChevronLeftIcon,
  DocumentChartBarIcon,
  HomeIcon,
  InboxArrowDownIcon,
  UserIcon,
} from '@heroicons/vue/24/outline';
import { Button, Dialog, Glass } from 'glisse-vue';
import { useDataConsumerStore } from '~/stores/dataConsumer';

const store = useDataConsumerStore();
const isReady = ref(false);
const isSidebarExpanded = ref(true);
const confirmLogoutOpen = ref(false);

const adminName = computed(() => {
  const user = store.getAdmin;
  if (user?.fname || user?.lname) {
    return `${user.fname || ''} ${user.lname || ''}`.trim();
  }
  return user?.username || 'Data Consumer';
});

const adminInitials = computed(() => {
  const user = store.getAdmin;
  if (user?.fname && user?.lname) {
    return `${user.fname.charAt(0)}${user.lname.charAt(0)}`.toUpperCase();
  }
  return user?.username?.substring(0, 2).toUpperCase() || 'DC';
});

const toggleSidebar = () => {
  isSidebarExpanded.value = !isSidebarExpanded.value;
};

const handleLogout = async () => {
  confirmLogoutOpen.value = false;
  store.logout();
  await navigateTo('/login');
};

onMounted(() => {
  isReady.value = true;
  if (window.innerWidth < 768) {
    isSidebarExpanded.value = false;
  }
});

if (import.meta.client) {
  window.addEventListener('resize', () => {
    if (window.innerWidth < 768) {
      isSidebarExpanded.value = false;
    }
  });
}
</script>

<style scoped>
.dc-shell {
  min-height: 100vh;
  display: flex;
}

.dc-sidebar {
  position: fixed;
  top: 16px;
  left: 16px;
  bottom: 16px;
  width: 264px;
  z-index: 200;
  transition: width 0.25s ease, transform 0.25s ease;
}

.dc-sidebar.is-collapsed {
  width: 82px;
}

.dc-sidebar-glass {
  height: 100%;
  border-radius: 24px;
  display: flex;
  flex-direction: column;
  padding: 16px 12px;
  overflow: hidden;
}

.dc-sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 4px 14px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}

.dc-logo-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.dc-logo-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, #5b4bd8 0%, #7c3aed 100%);
  color: #ffffff;
  flex-shrink: 0;
}

.dc-logo-text {
  font-size: 16px;
  font-weight: 700;
  color: #141926;
  white-space: nowrap;
}

.dc-user-pill {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 4px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}

.dc-avatar {
  width: 38px;
  height: 38px;
  border-radius: 9999px;
  background: linear-gradient(135deg, #5b4bd8 0%, #7c3aed 100%);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.dc-nav {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  overflow-y: auto;
}

.dc-nav-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dc-nav-footer {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid rgba(15, 23, 42, 0.08);
}

.dc-nav-heading {
  margin: 0 0 4px;
  padding: 0 10px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #64748b;
}

.dc-nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 14px;
  border: 0;
  background: transparent;
  color: #475569;
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
  white-space: nowrap;
}

.dc-nav-item:hover {
  background: rgba(255, 255, 255, 0.55);
  color: #141926;
}

.dc-nav-item.is-active {
  background: rgba(91, 75, 216, 0.14);
  color: #4f3cc9;
  font-weight: 600;
}

.dc-nav-item.dc-logout {
  width: 100%;
  text-align: left;
}

.dc-nav-item.dc-logout:hover {
  background: rgba(239, 68, 68, 0.12);
  color: #b91c1c;
}

.dc-main-col {
  flex: 1;
  min-width: 0;
  margin-left: 296px;
  padding: 16px 24px 32px 0;
  transition: margin-left 0.25s ease;
}

.dc-main-col.is-collapsed {
  margin-left: 114px;
}

.dc-topbar-wrap {
  position: sticky;
  top: 16px;
  z-index: 100;
  margin-bottom: 24px;
}

.dc-topbar {
  border-radius: 20px;
  padding: 14px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.dc-content-inner {
  max-width: 1360px;
  margin: 0 auto;
}

.dc-mobile-overlay {
  display: none;
}

.dc-mobile-menu-btn {
  display: none;
}

@media (max-width: 768px) {
  .dc-mobile-menu-btn {
    display: inline-flex;
  }

  .dc-mobile-overlay {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.35);
    backdrop-filter: blur(4px);
    z-index: 190;
  }

  .dc-sidebar {
    width: 264px !important;
    transform: translateX(calc(-100% - 32px));
  }

  .dc-sidebar.is-open {
    transform: translateX(0);
  }

  .dc-main-col,
  .dc-main-col.is-collapsed {
    margin-left: 0;
    padding: 12px 14px 28px;
  }
}
</style>
