<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { UserResponse } from '../api/generated'
import AppIcon from '../components/AppIcon.vue'
import AuthLayout from '../components/AuthLayout.vue'
import { ApiProblem, apiRequest } from '../lib/api'
import { appStore } from '../stores/app'

const route = useRoute()
const router = useRouter()
const busy = ref(false)
const message = ref('')
const error = ref('')
// Local builds point at the bundled Mailpit inbox; production builds hide it.
const localTools = import.meta.env.VITE_DEMO_MODE !== 'false'

const refreshVerification = async (): Promise<void> => {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const response = await apiRequest<UserResponse>('/me')
    const verified = await appStore.activateRemoteSession(response)
    if (verified) {
      appStore.showToast('Email confirmed. Your household is ready.')
      await router.replace('/app/dashboard')
      return
    }
    message.value = 'Not confirmed yet. Open the newest email from KeepProof and try again.'
  } catch (caught) {
    error.value =
      caught instanceof ApiProblem ? caught.problem.detail : 'We couldn’t check your email status.'
  } finally {
    busy.value = false
  }
}

const resend = async (): Promise<void> => {
  if (busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await apiRequest<void>('/email/verification-notification', { method: 'POST' })
    message.value = 'A new link is on its way.'
  } catch (caught) {
    error.value =
      caught instanceof ApiProblem ? caught.problem.detail : 'The email could not be sent again.'
  } finally {
    busy.value = false
  }
}

const signOut = async (): Promise<void> => {
  await appStore.signOut()
  await router.push('/register')
}

onMounted(async () => {
  if (route.query.verified === '1') await refreshVerification()
})
</script>

<template>
  <AuthLayout
    title="Confirm your email"
    :description="`Open the link we sent to ${appStore.state.user.email}. Your household opens as soon as the address is confirmed.`"
  >
    <div class="auth-form">
      <p v-if="message" class="c-banner" role="status">
        <AppIcon name="mail" />
        <span>{{ message }}</span>
      </p>
      <p v-if="error" class="c-field__helper c-field__helper--error" role="alert">
        <AppIcon name="circle-alert" :size="16" /> {{ error }}
      </p>
      <button
        class="c-button c-button--primary c-button--block"
        type="button"
        :disabled="busy"
        :aria-busy="busy"
        @click="refreshVerification"
      >
        I’ve opened the link
      </button>
      <button
        class="c-button c-button--secondary c-button--block"
        type="button"
        :disabled="busy"
        @click="resend"
      >
        Send the link again
      </button>
      <a
        v-if="localTools"
        class="text-link t-body-md"
        href="http://localhost:8025"
        target="_blank"
        rel="noreferrer"
      >
        Open the local Mailpit inbox
      </a>
    </div>
    <template #footer>
      Wrong address?
      <button class="c-button c-button--link" type="button" @click="signOut">
        Sign out and start again
      </button>
    </template>
  </AuthLayout>
</template>
