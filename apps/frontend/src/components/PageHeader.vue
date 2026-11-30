<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AppIcon from './AppIcon.vue'

defineProps<{
  title: string
  summary?: string
  aside?: string
  back?: { to: string; label: string }
}>()
</script>

<template>
  <header class="l-page-header">
    <div v-if="back" class="l-page-header__back">
      <RouterLink
        class="c-button c-button--secondary c-button--sm c-button--has-icon"
        :to="back.to"
      >
        <AppIcon name="chevron-left" :size="16" />
        {{ back.label }}
      </RouterLink>
    </div>
    <div class="l-page-header__text">
      <h1 class="l-page-header__title">{{ title }}</h1>
      <p v-if="summary" class="l-page-header__summary">{{ summary }}</p>
    </div>
    <p v-if="aside" class="l-page-header__aside">{{ aside }}</p>
    <div v-if="$slots.actions" class="l-page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>
