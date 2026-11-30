<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import AccountMenu from './AccountMenu.vue'
import AppIcon, { type IconName } from './AppIcon.vue'
import KpLogo from './KpLogo.vue'
import SearchDialog from './SearchDialog.vue'
import { appStore } from '../stores/app'

const route = useRoute()
const searchOpen = ref(false)

const navItems = [
  { to: '/app/dashboard', label: 'Overview', wide: false },
  { to: '/app/purchases', label: 'Purchases', wide: false },
  { to: '/app/deadlines', label: 'Deadlines', wide: false },
  { to: '/app/household', label: 'Household', wide: true },
  { to: '/app/privacy', label: 'Privacy', wide: true },
]

const tabItems: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/app/dashboard', label: 'This week', icon: 'house' },
  { to: '/app/purchases', label: 'Purchases', icon: 'receipt-text' },
  { to: '/app/deadlines', label: 'Deadlines', icon: 'calendar-clock' },
  { to: '/app/household', label: 'Household', icon: 'users' },
]

// The add flow hides its own entry point, as in the design.
const showAddPurchase = computed(
  () => !route.path.startsWith('/app/purchases/new') && !route.path.startsWith('/app/review/'),
)

const isActive = (to: string): boolean =>
  to === '/app/purchases'
    ? route.path === to || /^\/app\/purchases\/(?!new)/.test(route.path)
    : route.path === to || route.path.startsWith(`${to}/`)

const onKeydown = (event: KeyboardEvent): void => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchOpen.value = true
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="app-shell">
    <header class="top-bar">
      <div class="top-bar__inner l-container">
        <RouterLink
          class="c-logo top-bar__logo"
          to="/app/dashboard"
          aria-label="KeepProof overview"
        >
          <KpLogo />
        </RouterLink>

        <nav class="top-bar__nav c-tabs" aria-label="Primary">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            class="c-tab"
            :class="{ 'top-bar__nav-wide': item.wide }"
            :to="item.to"
            :aria-current="isActive(item.to) ? 'page' : undefined"
            active-class=""
            exact-active-class=""
          >
            {{ item.label }}
          </RouterLink>
        </nav>

        <div class="top-bar__actions">
          <button
            class="c-icon-button c-icon-button--ghost"
            type="button"
            aria-label="Search purchases (Ctrl K)"
            aria-haspopup="dialog"
            @click="searchOpen = true"
          >
            <AppIcon name="search" />
          </button>
          <AccountMenu />
          <RouterLink
            v-if="showAddPurchase"
            class="c-button c-button--primary c-button--has-icon top-bar__add"
            to="/app/purchases/new"
          >
            <AppIcon name="plus" />
            Add purchase
          </RouterLink>
          <RouterLink
            v-if="showAddPurchase"
            class="c-icon-button top-bar__add-compact"
            to="/app/purchases/new"
            aria-label="Add purchase"
          >
            <AppIcon name="plus" :size="24" />
          </RouterLink>
        </div>
      </div>
    </header>

    <main id="main-content" class="app-main l-container" tabindex="-1">
      <p v-if="appStore.state.demoMode" class="demo-note">
        <AppIcon name="info" :size="16" />
        Local demo with sample receipts. Changes stay in this browser tab.
      </p>
      <RouterView />
    </main>

    <nav class="tab-bar" aria-label="Primary">
      <RouterLink
        v-for="item in tabItems"
        :key="item.to"
        class="tab-bar__item"
        :to="item.to"
        :aria-current="isActive(item.to) ? 'page' : undefined"
        active-class=""
        exact-active-class=""
      >
        <AppIcon :name="item.icon" :size="24" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <SearchDialog v-model="searchOpen" />
  </div>
</template>
