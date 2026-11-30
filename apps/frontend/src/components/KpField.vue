<script setup lang="ts">
import { computed, useId } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  label: string
  hint?: string
  error?: string
  id?: string
}>()

const generatedId = useId()
const controlId = computed(() => props.id ?? `field-${generatedId}`)
const helperId = computed(() => `${controlId.value}-helper`)
const describedBy = computed(() => (props.error || props.hint ? helperId.value : undefined))
const slotProps = computed(() => ({
  id: controlId.value,
  describedBy: describedBy.value,
  invalid: Boolean(props.error),
}))
</script>

<!-- Label above the control, helper below; aria-describedby always points at the helper. -->
<template>
  <div class="c-field">
    <div class="c-field__label">
      <label :for="controlId">{{ label }}</label>
      <slot name="badge" />
    </div>
    <div class="c-field__control">
      <slot v-bind="slotProps" />
    </div>
    <p v-if="error" :id="helperId" class="c-field__helper c-field__helper--error">
      <AppIcon name="circle-alert" :size="16" />
      <span>{{ error }}</span>
    </p>
    <p v-else-if="hint" :id="helperId" class="c-field__helper">{{ hint }}</p>
  </div>
</template>
