<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import KpField from '../components/KpField.vue'
import PageHeader from '../components/PageHeader.vue'
import { ApiProblem, apiRequest } from '../lib/api'
import { firstName } from '../lib/people'
import { appStore } from '../stores/app'
import { validatePasswordChange, type ValidationErrors } from '../validation'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const profile = reactive({
  name: appStore.state.user.name,
  email: appStore.state.user.email,
  timezone: appStore.state.user.timezone,
})
const profileErrors = ref<Record<string, string>>({})
const profileBusy = ref(false)

const password = reactive({ current: '', next: '', confirmation: '' })
const passwordErrors = ref<ValidationErrors>({})
const passwordBusy = ref(false)

const timezones = computed(() => {
  const supported =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  const list = new Set([...supported, appStore.state.user.timezone, 'UTC'])
  return [...list].sort((left, right) => left.localeCompare(right))
})

const zoneLabel = (zone: string): string => {
  try {
    const name =
      new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' })
        .formatToParts(new Date())
        .find((part) => part.type === 'timeZoneName')?.value ?? ''
    return `${zone.replaceAll('_', ' ')}${name ? `, ${name.replace('GMT', 'UTC')}` : ''}`
  } catch {
    return zone
  }
}

const sharedWith = computed(() =>
  appStore.state.members
    .filter((member) => member.email !== appStore.state.user.email)
    .map((member) => firstName(member.name)),
)

const summary = computed(() =>
  sharedWith.value.length
    ? `Your sign-in and personal settings. Household settings are shared with ${sharedWith.value.join(', ')}.`
    : 'Your sign-in and personal settings.',
)

const problemErrors = (error: unknown): Record<string, string> => {
  if (!(error instanceof ApiProblem)) return { form: 'Your changes could not be saved.' }
  const fields = Object.fromEntries(
    Object.entries(error.problem.errors ?? {}).map(([key, messages]) => [key, messages[0] ?? '']),
  )
  return Object.keys(fields).length ? fields : { form: error.problem.detail }
}

const saveProfile = async (): Promise<void> => {
  if (profileBusy.value) return
  const errors: Record<string, string> = {}
  if (profile.name.trim().length < 2) errors.name = 'Enter your name.'
  if (!emailPattern.test(profile.email.trim())) errors.email = 'Enter a valid email address.'
  profileErrors.value = errors
  if (Object.keys(errors).length) return

  profileBusy.value = true
  try {
    await appStore.updateProfile({
      name: profile.name.trim(),
      email: profile.email.trim(),
      timezone: profile.timezone,
    })
  } catch (error) {
    profileErrors.value = problemErrors(error)
  } finally {
    profileBusy.value = false
  }
}

const changePassword = async (): Promise<void> => {
  if (passwordBusy.value) return
  passwordErrors.value = validatePasswordChange(
    password.current,
    password.next,
    password.confirmation,
  )
  if (Object.keys(passwordErrors.value).length) return
  if (appStore.state.demoMode) {
    appStore.showToast('The demo account keeps its sample password.', 'info')
    return
  }

  passwordBusy.value = true
  try {
    await apiRequest<void>('/me/password', {
      method: 'PUT',
      body: JSON.stringify({
        current_password: password.current,
        password: password.next,
        password_confirmation: password.confirmation,
      }),
    })
    password.current = ''
    password.next = ''
    password.confirmation = ''
    appStore.showToast('Password changed. Your other devices were signed out.')
  } catch (error) {
    const fields = problemErrors(error)
    passwordErrors.value = {
      currentPassword: fields.current_password ?? '',
      password: fields.password ?? fields.form ?? '',
    }
  } finally {
    passwordBusy.value = false
  }
}
</script>

<template>
  <div class="settings-page">
    <PageHeader title="Profile" :summary="summary" />

    <div class="l-workspace">
      <div class="settings-page__main">
        <form
          class="c-section"
          novalidate
          aria-labelledby="personal-title"
          @submit.prevent="saveProfile"
        >
          <div class="c-section__header">
            <h2 id="personal-title" class="c-section__title c-section__titles">Personal</h2>
          </div>
          <div class="form-grid">
            <KpField v-slot="{ id, describedBy, invalid }" label="Name" :error="profileErrors.name">
              <input
                :id="id"
                v-model="profile.name"
                class="c-input"
                autocomplete="name"
                maxlength="120"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Email"
              :hint="
                appStore.state.user.emailVerified
                  ? 'Confirmed. Reminders go here.'
                  : 'Not confirmed yet.'
              "
              :error="profileErrors.email"
            >
              <input
                :id="id"
                v-model="profile.email"
                class="c-input"
                type="email"
                autocomplete="email"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Time zone"
              hint="Reminders arrive at 9:00 in this time zone, and days left are counted here."
              :error="profileErrors.timezone"
            >
              <select
                :id="id"
                v-model="profile.timezone"
                class="c-select"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              >
                <option v-for="zone in timezones" :key="zone" :value="zone">
                  {{ zoneLabel(zone) }}
                </option>
              </select>
              <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" />
            </KpField>
          </div>
          <p v-if="profileErrors.form" class="c-field__helper c-field__helper--error" role="alert">
            <AppIcon name="circle-alert" :size="16" /> {{ profileErrors.form }}
          </p>
          <div>
            <button
              class="c-button c-button--primary"
              type="submit"
              :disabled="profileBusy"
              :aria-busy="profileBusy"
            >
              <AppIcon v-if="profileBusy" name="loader-circle" />
              {{ profileBusy ? 'Saving…' : 'Save changes' }}
            </button>
          </div>
        </form>

        <form
          class="c-section"
          novalidate
          aria-labelledby="password-title"
          @submit.prevent="changePassword"
        >
          <div class="c-section__header">
            <div class="c-section__titles">
              <h2 id="password-title" class="c-section__title">Password</h2>
              <p class="c-section__description">Changing it signs you out on other devices.</p>
            </div>
          </div>
          <div class="form-grid">
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Current password"
              :error="passwordErrors.currentPassword || undefined"
            >
              <input
                :id="id"
                v-model="password.current"
                class="c-input"
                type="password"
                autocomplete="current-password"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="New password"
              hint="At least 12 characters."
              :error="passwordErrors.password || undefined"
            >
              <input
                :id="id"
                v-model="password.next"
                class="c-input"
                type="password"
                autocomplete="new-password"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Repeat new password"
              :error="passwordErrors.passwordConfirmation"
            >
              <input
                :id="id"
                v-model="password.confirmation"
                class="c-input"
                type="password"
                autocomplete="new-password"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
          </div>
          <div>
            <button
              class="c-button c-button--secondary"
              type="submit"
              :disabled="passwordBusy"
              :aria-busy="passwordBusy"
            >
              {{ passwordBusy ? 'Changing…' : 'Change password' }}
            </button>
          </div>
        </form>
      </div>

      <aside class="c-note-stack">
        <div class="c-note">
          <h2>Looking for something else?</h2>
          <p>
            Reminder times are in
            <RouterLink class="text-link" to="/app/notifications">Notifications</RouterLink>.
            Exporting or deleting your data is in
            <RouterLink class="text-link" to="/app/privacy">Privacy</RouterLink>.
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
