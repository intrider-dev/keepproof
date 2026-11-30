<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'

defineProps<{ title: string }>()
const open = defineModel<boolean>({ required: true })
const dialog = ref<HTMLDialogElement | null>(null)

// Native <dialog> + showModal(): focus trap, Esc and the inert page come from the platform.
watch(
  open,
  async (isOpen) => {
    await nextTick()
    const element = dialog.value
    if (!element) return
    if (isOpen && !element.open) {
      element.showModal()
      element.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    } else if (!isOpen && element.open) {
      element.close()
    }
  },
  { immediate: true },
)

const close = (): void => {
  open.value = false
}
</script>

<template>
  <dialog ref="dialog" class="c-dialog" :aria-label="title" @close="close">
    <div class="c-dialog__header">
      <h2 class="c-dialog__title">{{ title }}</h2>
      <button
        class="c-icon-button c-icon-button--sm"
        type="button"
        aria-label="Close"
        @click="close"
      >
        <AppIcon name="x" />
      </button>
    </div>
    <div class="c-dialog__body"><slot /></div>
    <div class="c-dialog__actions">
      <slot name="actions" :close="close" />
    </div>
  </dialog>
</template>
