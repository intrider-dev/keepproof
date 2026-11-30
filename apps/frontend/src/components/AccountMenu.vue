<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AppIcon from './AppIcon.vue'
import { appStore } from '../stores/app'
import { setThemePreference, themePreference, type ThemePreference } from '../lib/theme'
import { initials } from '../lib/people'

const router = useRouter()
const open = ref(false)
const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)

const themes: Array<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Auto' },
]

const householdLabel = computed(() => appStore.state.user.householdName || 'Household')

const focusable = (): HTMLElement[] =>
  Array.from(
    menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]') ?? [],
  )

const close = (returnFocus = true): void => {
  open.value = false
  if (returnFocus) trigger.value?.focus()
}

const onDocumentPointer = (event: PointerEvent): void => {
  const target = event.target as Node
  if (!menu.value?.contains(target) && !trigger.value?.contains(target)) close(false)
}

watch(open, async (isOpen) => {
  if (isOpen) {
    document.addEventListener('pointerdown', onDocumentPointer)
    await nextTick()
    focusable()[0]?.focus()
  } else {
    document.removeEventListener('pointerdown', onDocumentPointer)
  }
})

onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer))

// role=menu keyboard model: arrows move, Home/End jump, Esc returns focus to the trigger.
const onMenuKeydown = (event: KeyboardEvent): void => {
  const items = focusable()
  const index = items.indexOf(document.activeElement as HTMLElement)
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    items[(index + 1) % items.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    items[(index - 1 + items.length) % items.length]?.focus()
  } else if (event.key === 'Home') {
    event.preventDefault()
    items[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    items.at(-1)?.focus()
  } else if (event.key === 'Tab') {
    close(false)
  }
}

const onTriggerKeydown = (event: KeyboardEvent): void => {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    open.value = true
  }
}

const signOut = async (): Promise<void> => {
  close(false)
  await appStore.signOut()
  await router.push('/')
}
</script>

<template>
  <div class="account-menu">
    <button
      ref="trigger"
      class="c-button c-button--ghost c-button--has-icon account-menu__trigger"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="open"
      aria-controls="account-menu"
      @click="open = !open"
      @keydown="onTriggerKeydown"
    >
      <AppIcon name="users" />
      <span class="account-menu__household">{{ householdLabel }}</span>
    </button>

    <div
      v-if="open"
      id="account-menu"
      ref="menu"
      class="c-menu account-menu__panel"
      role="menu"
      aria-label="Account"
      @keydown="onMenuKeydown"
    >
      <div class="account-menu__person">
        <span class="c-avatar" aria-hidden="true">{{ initials(appStore.state.user.name) }}</span>
        <span class="account-menu__identity">
          <span class="t-body-md-strong">{{ appStore.state.user.name }}</span>
          <span class="t-caption-md t-secondary">{{ appStore.state.user.email }}</span>
          <span v-if="appStore.state.demoMode" class="t-caption-md t-secondary">
            Local demo with sample data
          </span>
        </span>
      </div>
      <div class="c-menu__group" role="group">
        <RouterLink class="c-menu__item" role="menuitem" to="/app/profile" @click="close(false)">
          <AppIcon name="user-round" :size="16" /> Profile
        </RouterLink>
        <RouterLink class="c-menu__item" role="menuitem" to="/app/household" @click="close(false)">
          <AppIcon name="users" :size="16" /> Household: {{ householdLabel }}
        </RouterLink>
        <RouterLink
          class="c-menu__item"
          role="menuitem"
          to="/app/notifications"
          @click="close(false)"
        >
          <AppIcon name="bell" :size="16" /> Notifications
        </RouterLink>
        <RouterLink class="c-menu__item" role="menuitem" to="/app/privacy" @click="close(false)">
          <AppIcon name="shield" :size="16" /> Privacy
        </RouterLink>
      </div>
      <div class="c-menu__group account-menu__theme" role="group" aria-labelledby="theme-label">
        <span id="theme-label" class="t-body-md">Theme</span>
        <span class="c-segment">
          <button
            v-for="theme in themes"
            :key="theme.value"
            class="c-segment__item"
            type="button"
            role="menuitemradio"
            :aria-checked="themePreference === theme.value"
            @click="setThemePreference(theme.value)"
          >
            {{ theme.label }}
          </button>
        </span>
      </div>
      <div class="c-menu__group" role="group">
        <button class="c-menu__item" type="button" role="menuitem" @click="signOut">
          <AppIcon name="log-out" :size="16" /> Sign out
        </button>
      </div>
    </div>
  </div>
</template>
