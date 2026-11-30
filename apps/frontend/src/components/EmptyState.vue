<script setup lang="ts">
import AppIcon from './AppIcon.vue'

withDefaults(
  defineProps<{
    title: string
    description: string
    kind?: 'empty' | 'error'
    headingLevel?: 'h1' | 'h2'
  }>(),
  { kind: 'empty', headingLevel: 'h2' },
)

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="c-empty-state" :role="kind === 'error' ? 'alert' : undefined">
    <component :is="headingLevel" class="c-empty-state__title">{{ title }}</component>
    <p class="c-empty-state__text">{{ description }}</p>
    <div v-if="kind === 'error' || $slots.default" class="c-empty-state__actions">
      <button
        v-if="kind === 'error'"
        class="c-button c-button--secondary c-button--has-icon"
        type="button"
        @click="emit('retry')"
      >
        <AppIcon name="refresh-cw" /> Try again
      </button>
      <slot />
    </div>
  </div>
</template>
