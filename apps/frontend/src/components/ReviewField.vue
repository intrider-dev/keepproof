<script setup lang="ts">
import { computed } from 'vue'
import type { ExtractionField } from '../types'
import AppIcon from './AppIcon.vue'
import KpBadge from './KpBadge.vue'
import { confidencePercent } from '../lib/format'

const props = defineProps<{
  field: ExtractionField
  modelValue: string
  error?: string
  unit?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [key: ExtractionField['key']]
}>()

/**
 * read: confident (>= 0.9) and valid; check: lower confidence or validation errors;
 * missing: the extractor found nothing; edited: the person changed the proposed value.
 */
const status = computed<'read' | 'check' | 'missing' | 'edited'>(() => {
  if (props.field.found === false && !props.modelValue.trim()) return 'missing'
  if (props.field.found !== false && props.modelValue !== props.field.value) return 'edited'
  if (props.field.found === false) return 'edited'
  if (props.field.confidence < 0.9 || props.field.errors.length) return 'check'
  return 'read'
})

const inputId = computed(() => `review-${props.field.key}`)
const helperId = computed(() => `${inputId.value}-helper`)

const helper = computed(() => {
  if (props.error) return props.error
  if (status.value === 'missing')
    return 'Not on this receipt. Check the box or the maker’s website.'
  if (status.value === 'edited') return 'Changed by you.'
  const confidence = `${confidencePercent(props.field.confidence)} sure`
  if (status.value === 'check')
    return `${props.field.errors[0] ?? props.field.source} · ${confidence}`
  return `${props.field.source} · ${confidence}`
})

const tone = computed(() => (props.error || status.value === 'missing' ? 'critical' : undefined))
</script>

<template>
  <div class="c-field c-review-field" :class="`c-review-field--${status}`">
    <div class="c-field__label">
      <label :for="inputId">{{ field.label }}</label>
      <KpBadge v-if="status === 'check'" tone="attention">Check</KpBadge>
      <KpBadge v-else-if="status === 'missing'" tone="critical">Missing</KpBadge>
    </div>
    <div class="c-field__control">
      <input
        :id="inputId"
        class="c-input c-review-field__input"
        :class="{ 'c-input--with-trailing': unit }"
        :type="field.type ?? 'text'"
        :inputmode="field.inputMode === 'numeric' ? 'numeric' : field.inputMode"
        :value="modelValue"
        :placeholder="status === 'missing' ? `Add ${field.label.toLowerCase()}` : undefined"
        :aria-invalid="Boolean(error) || status === 'missing'"
        :aria-describedby="helperId"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        @focus="emit('focus', field.key)"
      />
      <span v-if="unit" class="c-field__icon c-field__icon--trailing t-body-md">{{ unit }}</span>
    </div>
    <p
      :id="helperId"
      class="c-field__helper"
      :class="{ 'c-field__helper--error': tone === 'critical' }"
      :aria-live="error ? 'polite' : 'off'"
    >
      <AppIcon v-if="error" name="circle-alert" :size="16" />
      <span>{{ helper }}</span>
    </p>
  </div>
</template>
