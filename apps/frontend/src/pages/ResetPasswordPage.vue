<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import AuthLayout from '../components/AuthLayout.vue'
import KpField from '../components/KpField.vue'
import { ApiProblem, apiRequest } from '../lib/api'
import { validatePasswordReset, type ValidationErrors } from '../validation'

const route = useRoute()
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const email = computed(() => (typeof route.query.email === 'string' ? route.query.email : ''))
const form = reactive({ password: '' })
const visible = ref(false)
const errors = ref<ValidationErrors>({})
const requestError = ref('')
const complete = ref(false)
const busy = ref(false)

const hint = computed(() =>
  form.password.length >= 12
    ? 'Long enough.'
    : 'At least 12 characters. A short phrase works well.',
)

const submit = async (): Promise<void> => {
  if (busy.value) return
  errors.value = validatePasswordReset(email.value, form.password, form.password, token.value)
  requestError.value = ''
  if (errors.value.link || errors.value.email) {
    requestError.value = errors.value.link ?? 'This reset link is incomplete. Request a new one.'
    return
  }
  if (Object.keys(errors.value).length) return

  busy.value = true
  try {
    await apiRequest<void>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token: token.value,
        email: email.value,
        password: form.password,
        password_confirmation: form.password,
      }),
    })
    complete.value = true
  } catch (error) {
    requestError.value =
      error instanceof ApiProblem
        ? error.problem.detail
        : 'Your password could not be reset. Please request a new link.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthLayout
    v-if="complete"
    title="Password saved"
    description="Sign in with your new password. Other devices were signed out."
  >
    <RouterLink class="c-button c-button--primary c-button--block" to="/login">Sign in</RouterLink>
  </AuthLayout>

  <AuthLayout
    v-else
    title="Choose a new password"
    description="Other devices signed in to your account will be signed out."
  >
    <form class="auth-form" novalidate @submit.prevent="submit">
      <KpField
        v-slot="{ id, describedBy, invalid }"
        label="New password"
        :hint="hint"
        :error="errors.password"
      >
        <input
          :id="id"
          v-model="form.password"
          class="c-input c-input--with-trailing"
          :type="visible ? 'text' : 'password'"
          autocomplete="new-password"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
        />
        <button
          class="c-icon-button c-icon-button--sm password-toggle"
          type="button"
          :aria-label="visible ? 'Hide password' : 'Show password'"
          :aria-pressed="visible"
          @click="visible = !visible"
        >
          <AppIcon name="eye" />
        </button>
      </KpField>
      <p v-if="requestError" class="c-field__helper c-field__helper--error" role="alert">
        <AppIcon name="circle-alert" :size="16" /> {{ requestError }}
        <RouterLink class="text-link" to="/forgot-password">Request a new link</RouterLink>
      </p>
      <button
        class="c-button c-button--primary c-button--block"
        type="submit"
        :disabled="busy"
        :aria-busy="busy"
      >
        {{ busy ? 'Saving…' : 'Save password' }}
      </button>
    </form>
  </AuthLayout>
</template>
