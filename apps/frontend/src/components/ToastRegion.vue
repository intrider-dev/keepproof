<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import { appStore } from '../stores/app'
</script>

<template>
  <div class="c-toast-region" aria-live="polite" aria-atomic="true">
    <div
      v-if="appStore.toast.value"
      class="c-toast"
      :class="{ 'c-toast--danger': appStore.toast.value.tone === 'danger' }"
    >
      <AppIcon :name="appStore.toast.value.tone === 'danger' ? 'circle-alert' : 'circle-check'" />
      <span>{{ appStore.toast.value.message }}</span>
      <button
        class="c-toast__action"
        type="button"
        aria-label="Dismiss notification"
        @click="appStore.toast.value = null"
      >
        <AppIcon name="x" :size="16" />
      </button>
    </div>
  </div>
</template>
