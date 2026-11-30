<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { UserResponse } from '../api/generated'
import AppIcon from '../components/AppIcon.vue'
import AuthLayout from '../components/AuthLayout.vue'
import KpField from '../components/KpField.vue'
import { ApiProblem, apiRequest } from '../lib/api'
import { appStore } from '../stores/app'
import { validateRegistration, type ValidationErrors } from '../validation'

const router = useRouter()
const browserTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

const form = reactive({ name: '', email: '', password: '' })
const errors = ref<ValidationErrors>({})
const requestError = ref('')
const busy = ref(false)

const submit = async (): Promise<void> => {
  if (busy.value) return
  // One password field, as designed; the API still receives the confirmation it expects.
  errors.value = validateRegistration(form.name, form.email, form.password, form.password)
  requestError.value = ''
  if (Object.keys(errors.value).length) {
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    )
    return
  }

  busy.value = true
  try {
    const response = await apiRequest<UserResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        password_confirmation: form.password,
        timezone: browserTimezone(),
        locale: 'en',
      }),
    })
    await appStore.activateRemoteSession(response)
    await router.push('/verify-email')
  } catch (error) {
    if (error instanceof ApiProblem && error.problem.errors) {
      errors.value = Object.fromEntries(
        Object.entries(error.problem.errors).map(([key, messages]) => [key, messages[0] ?? '']),
      )
    }
    requestError.value =
      error instanceof ApiProblem
        ? error.problem.detail
        : 'Account creation failed. Please try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthLayout
    title="Create an account"
    description="Free for your household. Receipts stay private."
  >
    <form class="auth-form" novalidate @submit.prevent="submit">
      <KpField v-slot="{ id, describedBy, invalid }" label="Your name" :error="errors.name">
        <input
          :id="id"
          v-model="form.name"
          class="c-input"
          autocomplete="name"
          maxlength="120"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
        />
      </KpField>
      <KpField v-slot="{ id, describedBy, invalid }" label="Email" :error="errors.email">
        <input
          :id="id"
          v-model="form.email"
          class="c-input"
          type="email"
          autocomplete="email"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
        />
      </KpField>
      <KpField
        v-slot="{ id, describedBy, invalid }"
        label="Password"
        hint="At least 12 characters. A short phrase works well."
        :error="errors.password"
      >
        <input
          :id="id"
          v-model="form.password"
          class="c-input"
          type="password"
          autocomplete="new-password"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
        />
      </KpField>
      <p v-if="requestError" class="c-field__helper c-field__helper--error" role="alert">
        <AppIcon name="circle-alert" :size="16" /> {{ requestError }}
      </p>
      <button
        class="c-button c-button--primary c-button--block"
        type="submit"
        :disabled="busy"
        :aria-busy="busy"
      >
        <AppIcon v-if="busy" name="loader-circle" />
        {{ busy ? 'Creating your account…' : 'Create account' }}
      </button>
    </form>
    <template #footer>
      Already have an account? <RouterLink class="text-link" to="/login">Sign in</RouterLink>
    </template>
  </AuthLayout>
</template>
