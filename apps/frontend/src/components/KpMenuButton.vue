<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import AppIcon, { type IconName } from './AppIcon.vue'

export interface MenuAction {
  id: string
  label: string
  icon?: IconName
  danger?: boolean
}

const props = withDefaults(
  defineProps<{
    label: string
    actions: MenuAction[]
    size?: 'md' | 'sm'
    variant?: 'ghost' | 'secondary'
  }>(),
  { size: 'md', variant: 'ghost' },
)
const emit = defineEmits<{ select: [id: string] }>()

const open = ref(false)
const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const menuId = `menu-${useId()}`

const items = (): HTMLElement[] =>
  Array.from(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])

const close = (returnFocus = true): void => {
  open.value = false
  if (returnFocus) trigger.value?.focus()
}

const onPointer = (event: PointerEvent): void => {
  const target = event.target as Node
  if (!menu.value?.contains(target) && !trigger.value?.contains(target)) close(false)
}

watch(open, async (isOpen) => {
  if (isOpen) {
    document.addEventListener('pointerdown', onPointer)
    await nextTick()
    items()[0]?.focus()
  } else {
    document.removeEventListener('pointerdown', onPointer)
  }
})

onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointer))

const onKeydown = (event: KeyboardEvent): void => {
  const list = items()
  const index = list.indexOf(document.activeElement as HTMLElement)
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    list[(index + 1) % list.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    list[(index - 1 + list.length) % list.length]?.focus()
  } else if (event.key === 'Tab') {
    close(false)
  }
}

const choose = (id: string): void => {
  close()
  emit('select', id)
}

// Destructive actions sit in their own group at the end, as the design asks.
const safeActions = () => props.actions.filter((action) => !action.danger)
const dangerActions = () => props.actions.filter((action) => action.danger)
</script>

<template>
  <div class="menu-button">
    <button
      ref="trigger"
      class="c-icon-button"
      :class="[`c-icon-button--${variant}`, { 'c-icon-button--sm': size === 'sm' }]"
      type="button"
      :aria-label="label"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="menuId"
      @click="open = !open"
    >
      <AppIcon name="ellipsis" />
    </button>
    <div
      v-if="open"
      :id="menuId"
      ref="menu"
      class="c-menu menu-button__panel"
      role="menu"
      :aria-label="label"
      @keydown="onKeydown"
    >
      <div v-if="safeActions().length" class="c-menu__group" role="group">
        <button
          v-for="action in safeActions()"
          :key="action.id"
          class="c-menu__item"
          type="button"
          role="menuitem"
          @click="choose(action.id)"
        >
          <AppIcon v-if="action.icon" :name="action.icon" :size="16" />
          {{ action.label }}
        </button>
      </div>
      <div v-if="dangerActions().length" class="c-menu__group" role="group">
        <button
          v-for="action in dangerActions()"
          :key="action.id"
          class="c-menu__item c-menu__item--danger"
          type="button"
          role="menuitem"
          @click="choose(action.id)"
        >
          <AppIcon v-if="action.icon" :name="action.icon" :size="16" />
          {{ action.label }}
        </button>
      </div>
    </div>
  </div>
</template>
