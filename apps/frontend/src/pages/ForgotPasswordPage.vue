<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import AuthLayout from '../components/AuthLayout.vue'
import KpField from '../components/KpField.vue'
import { ApiProblem, apiRequest } from '../lib/api'
import { validateInviteEmail } from '../validation'

const email = ref('')
const fieldError = ref('')
const requestError = ref('')
const sent = ref(false)
const busy = ref(false)

const send = async (): Promise<void> => {
  if (busy.value) return
  fieldError.value = validateInviteEmail(email.value) ?? ''
  requestError.value = ''
  if (fieldError.value) return

  busy.value = true
  try {
    await apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: email.value.trim() }),
    })
    sent.value = true
  } catch (error) {
    requestError.value =
      error instanceof ApiProblem
        ? error.problem.detail
        : 'The reset link could not be sent. Please try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthLayout
    :title="sent ? 'Check your email' : 'Reset your password'"
    :description="
      sent
        ? `If ${email.trim()} has an account, a reset link is on its way. It works for one hour.`
        : 'Enter the email you sign in with and we’ll send a link to choose a new password.'
    "
  >
    <form class="auth-form" novalidate @submit.prevent="send">
      <KpField v-if="!sent" v-slot="{ id, describedBy, invalid }" label="Email" :error="fieldError">
        <input
          :id="id"
          v-model="email"
          class="c-input"
          type="email"
          autocomplete="email"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
        />
      </KpField>
      <p v-if="requestError" class="c-field__helper c-field__helper--error" role="alert">
        <AppIcon name="circle-alert" :size="16" /> {{ requestError }}
      </p>
      <p v-if="sent" class="sr-only" role="status">Reset link sent.</p>
      <button
        class="c-button c-button--block"
        :class="sent ? 'c-button--secondary' : 'c-button--primary'"
        type="submit"
        :disabled="busy"
        :aria-busy="busy"
      >
        {{ busy ? 'Sending…' : sent ? 'Send again' : 'Send reset link' }}
      </button>
    </form>
    <template #footer>
      Remembered it? <RouterLink class="text-link" to="/login">Sign in</RouterLink>
    </template>
  </AuthLayout>
</template>
