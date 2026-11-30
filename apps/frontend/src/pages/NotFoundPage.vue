<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AuthLayout from '../components/AuthLayout.vue'
</script>

<template>
  <AuthLayout
    title="This page doesn’t exist"
    description="The link may be old, or the purchase was deleted by someone in your household."
  >
    <RouterLink class="c-button c-button--primary c-button--block" to="/app/dashboard"
      >Go to overview</RouterLink
    >
  </AuthLayout>
</template>
