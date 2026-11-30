<script setup lang="ts">
import { ref, useId } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from './AppIcon.vue'

const props = withDefaults(
  defineProps<{
    busy?: boolean
    busyLabel?: string
    fileName?: string
    error?: { title: string; detail: string }
    manualTo?: string
    maxBytes?: number
  }>(),
  { busyLabel: 'Uploading…', manualTo: '/app/purchases/new/manual', maxBytes: 10 * 1024 * 1024 },
)

const emit = defineEmits<{ select: [file: File]; reject: [title: string, detail: string] }>()

const inputId = `receipt-file-${useId()}`
const dragover = ref(false)
const accepted = ['image/jpeg', 'image/png', 'application/pdf']

// Type and size are checked before upload; the server checks content again.
const take = (file: File | undefined): void => {
  dragover.value = false
  if (!file) return
  if (!accepted.includes(file.type)) {
    emit('reject', 'This file type is not supported', 'Use a JPG, PNG or PDF receipt.')
    return
  }
  if (file.size > props.maxBytes) {
    const megabytes = Math.ceil(file.size / (1024 * 1024))
    emit(
      'reject',
      `This file is ${megabytes} MB`,
      'Receipts can be up to 10 MB. Export the PDF again at a lower quality or take a photo of the paper receipt.',
    )
    return
  }
  emit('select', file)
}

const onChange = (event: Event): void => {
  const input = event.target as HTMLInputElement
  take(input.files?.[0])
  input.value = ''
}

const onDrop = (event: DragEvent): void => {
  event.preventDefault()
  take(event.dataTransfer?.files?.[0])
}
</script>

<template>
  <div
    class="c-file-drop"
    :class="{ 'c-file-drop--dragover': dragover, 'c-file-drop--error': error && !busy }"
    @dragover.prevent="dragover = true"
    @dragleave.prevent="dragover = false"
    @drop="onDrop"
  >
    <template v-if="busy">
      <div class="c-file-drop__file">
        <AppIcon name="file-text" :size="24" />
        <div class="c-file-drop__text">
          <p class="t-body-md-strong">{{ fileName }}</p>
          <p class="c-file-drop__hint" role="status">{{ busyLabel }}</p>
        </div>
      </div>
      <div class="c-progress c-progress--indeterminate" aria-hidden="true">
        <div class="c-progress__value"></div>
      </div>
    </template>

    <template v-else-if="error">
      <div class="c-file-drop__file">
        <AppIcon class="t-critical" name="circle-alert" :size="24" />
        <div class="c-file-drop__text">
          <p class="c-file-drop__title" role="alert">{{ error.title }}</p>
          <p class="c-file-drop__hint">{{ error.detail }}</p>
        </div>
      </div>
      <div class="c-file-drop__actions c-file-drop__actions--indented">
        <label class="c-button c-button--secondary" :for="inputId">Choose another file</label>
      </div>
    </template>

    <template v-else>
      <AppIcon name="upload" :size="24" />
      <div class="c-file-drop__text">
        <p class="c-file-drop__title">{{ dragover ? 'Drop to upload' : 'Drop a receipt here' }}</p>
        <p class="c-file-drop__hint">JPG, PNG or PDF, up to 10 MB. One receipt per file.</p>
      </div>
      <div class="c-file-drop__actions" :class="{ 'is-hidden': dragover }">
        <label class="c-button c-button--secondary c-file-drop__camera" :for="`${inputId}-camera`">
          <AppIcon name="camera" /> Take photo
        </label>
        <label class="c-button c-button--secondary" :for="inputId">Choose file</label>
        <RouterLink class="c-button c-button--ghost" :to="manualTo">Enter manually</RouterLink>
      </div>
    </template>

    <input
      :id="inputId"
      class="c-file-drop__input"
      type="file"
      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
      aria-label="Choose a receipt file"
      :disabled="busy"
      @change="onChange"
    />
    <input
      :id="`${inputId}-camera`"
      class="c-file-drop__input"
      type="file"
      accept="image/jpeg,image/png"
      capture="environment"
      aria-label="Take a photo of the receipt"
      tabindex="-1"
      :disabled="busy"
      @change="onChange"
    />
  </div>
</template>
