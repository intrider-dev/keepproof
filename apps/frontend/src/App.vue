<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterView } from 'vue-router'
import ToastRegion from './components/ToastRegion.vue'

const online = ref(navigator.onLine)

const updateConnection = () => {
  online.value = navigator.onLine
}

onMounted(() => {
  window.addEventListener('online', updateConnection)
  window.addEventListener('offline', updateConnection)
})

onBeforeUnmount(() => {
  window.removeEventListener('online', updateConnection)
  window.removeEventListener('offline', updateConnection)
})
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <p v-if="!online" class="c-banner c-banner--attention offline-banner" role="status">
    You’re offline. What’s on screen stays readable; saving waits until you’re back.
  </p>
  <RouterView />
  <ToastRegion />
</template>
