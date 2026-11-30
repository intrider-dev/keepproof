<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { UserResponse } from '../api/generated'
import AppIcon from '../components/AppIcon.vue'
import AuthLayout from '../components/AuthLayout.vue'
import KpField from '../components/KpField.vue'
import { ApiProblem, apiRequest } from '../lib/api'
import { appStore } from '../stores/app'
import { validateLogin, type ValidationErrors } from '../validation'

const route = useRoute()
const router = useRouter()
const form = reactive({ email: '', password: '' })
const errors = ref<ValidationErrors>({})
const requestError = ref(
  route.query.unavailable === '1'
    ? 'KeepProof can’t reach the server right now. Try again in a moment.'
    : '',
)
const busy = ref(false)
// Local builds offer the seeded demo account; production builds set VITE_DEMO_MODE=false.
const demoEnabled = import.meta.env.VITE_DEMO_MODE !== 'false'

const fillDemo = (): void => {
  form.email = 'demo@keepproof.local'
  form.password = 'KeepProof!2026'
  errors.value = {}
  requestError.value = ''
}

const submit = async (): Promise<void> => {
  if (busy.value) return
  errors.value = validateLogin(form.email, form.password)
  requestError.value = ''
  if (Object.keys(errors.value).length) {
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    )
    return
  }

  busy.value = true
  try {
    const response = await apiRequest<UserResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(form),
    })
    const verified = await appStore.activateRemoteSession(response)
    if (!verified) {
      await router.push('/verify-email')
      return
    }
    const redirect =
      typeof route.query.redirect === 'string' ? route.query.redirect : '/app/dashboard'
    await router.push(
      redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/app/dashboard',
    )
  } catch (error) {
    requestError.value =
      error instanceof ApiProblem ? error.problem.detail : 'Sign in failed. Please try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthLayout title="Sign in">
    <form class="auth-form" novalidate @submit.prevent="submit">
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
      <KpField v-slot="{ id, describedBy, invalid }" label="Password" :error="errors.password">
        <input
          :id="id"
          v-model="form.password"
          class="c-input"
          type="password"
          autocomplete="current-password"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
        />
      </KpField>
      <RouterLink class="text-link auth-form__forgot t-body-md" to="/forgot-password"
        >Forgot password?</RouterLink
      >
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
        {{ busy ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>
    <template #footer>
      New to KeepProof? <RouterLink class="text-link" to="/register">Create an account</RouterLink>
      <template v-if="demoEnabled">
        <br />
        Running locally?
        <button class="c-button c-button--link" type="button" @click="fillDemo">
          Fill the demo account
        </button>
      </template>
    </template>
  </AuthLayout>
</template>
