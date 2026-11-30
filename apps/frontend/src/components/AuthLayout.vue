<script setup lang="ts">
import { RouterLink } from 'vue-router'
import KpLogo from './KpLogo.vue'

defineProps<{ title: string; description?: string }>()
</script>

<template>
  <div class="auth-layout l-container">
    <header class="auth-layout__top">
      <RouterLink class="c-logo" to="/" aria-label="KeepProof home">
        <KpLogo />
      </RouterLink>
    </header>
    <main id="main-content" class="auth-layout__main" tabindex="-1">
      <div class="auth-layout__form">
        <div class="auth-layout__heading">
          <h1 class="t-display-md">{{ title }}</h1>
          <p v-if="description" class="t-body-lg t-secondary">{{ description }}</p>
        </div>
        <slot />
        <p v-if="$slots.footer" class="auth-layout__footer t-body-md t-secondary">
          <slot name="footer" />
        </p>
      </div>
      <aside v-if="$slots.aside" class="auth-layout__aside">
        <slot name="aside" />
      </aside>
    </main>
  </div>
</template>
