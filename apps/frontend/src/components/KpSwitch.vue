<script setup lang="ts">
defineProps<{ label: string; disabled?: boolean; describedBy?: string }>()
const checked = defineModel<boolean>({ required: true })
</script>

<!-- Switches apply immediately; use a checkbox when a setting waits for "Save". -->
<template>
  <button
    class="c-switch"
    type="button"
    role="switch"
    :aria-checked="checked"
    :aria-describedby="describedBy"
    :disabled="disabled"
    @click="checked = !checked"
  >
    <span class="c-switch__track" aria-hidden="true"><span class="c-switch__thumb"></span></span>
    <span>{{ label }}</span>
  </button>
</template>
