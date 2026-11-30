<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import KpField from '../components/KpField.vue'
import PageHeader from '../components/PageHeader.vue'
import { ApiProblem } from '../lib/api'
import { pluralize } from '../lib/format'
import { firstName } from '../lib/people'
import { appStore } from '../stores/app'
import { deletionPhraseIsValid } from '../validation'

const router = useRouter()
const phrase = ref('')
const password = ref('')
const busy = ref(false)
const requestError = ref('')
const passwordError = ref('')

const me = computed(() =>
  appStore.state.members.find((member) => member.email === appStore.state.user.email),
)
const others = computed(() => appStore.state.members.filter((member) => member !== me.value))
const isOwner = computed(() => me.value?.role === 'Owner')
// The API refuses to delete an owner who still shares the household (HTTP 409).
const blockedByMembers = computed(() => isOwner.value && others.value.length > 0)
const receiptFiles = computed(
  () => appStore.state.purchases.filter((purchase) => purchase.document?.retainOriginal).length,
)

const canDelete = computed(
  () =>
    deletionPhraseIsValid(phrase.value) &&
    (appStore.state.demoMode || password.value.length > 0) &&
    !blockedByMembers.value,
)

const submit = async (): Promise<void> => {
  if (busy.value || !canDelete.value) return
  busy.value = true
  requestError.value = ''
  passwordError.value = ''
  try {
    await appStore.deleteAccount(password.value)
    await router.push({ path: '/', query: { deleted: '1' } })
  } catch (error) {
    const detail =
      error instanceof ApiProblem ? error.problem.detail : 'The account could not be deleted.'
    if (error instanceof ApiProblem && error.problem.status === 422) passwordError.value = detail
    else requestError.value = detail
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="settings-page">
    <PageHeader title="Delete your account" :back="{ to: '/app/privacy', label: 'Privacy' }" />

    <div class="l-workspace">
      <form class="settings-page__main" novalidate @submit.prevent="submit">
        <section class="c-section" aria-labelledby="will-delete">
          <div class="c-section__header">
            <h2 id="will-delete" class="c-section__title c-section__titles">This will delete</h2>
          </div>
          <ul class="deletion-list">
            <li>
              <AppIcon name="trash-2" />
              Your account and sign-in for {{ appStore.state.user.email }}
            </li>
            <li v-if="isOwner && !blockedByMembers">
              <AppIcon name="trash-2" />
              The {{ appStore.state.user.householdName }} household, because you are its owner
            </li>
            <li v-if="isOwner && !blockedByMembers">
              <AppIcon name="trash-2" />
              {{ pluralize(appStore.state.purchases.length, 'purchase') }},
              {{ pluralize(receiptFiles, 'receipt file') }} and all reminders
            </li>
          </ul>
          <p v-if="blockedByMembers" class="c-banner c-banner--attention" role="status">
            <AppIcon name="users" />
            <span>
              {{ others.map((member) => firstName(member.name)).join(', ') }}
              {{ others.length === 1 ? 'shares' : 'share' }} this household. Make someone else the
              owner or remove them in
              <RouterLink class="text-link" to="/app/household">Household</RouterLink>
              first, so their purchases aren’t deleted with your account.
            </span>
          </p>
          <p v-else-if="!isOwner" class="t-body-md t-secondary">
            Purchases you added stay with the {{ appStore.state.user.householdName }} household.
          </p>
        </section>

        <section class="c-section" aria-labelledby="confirm-title">
          <div class="c-section__header">
            <h2 id="confirm-title" class="c-section__title c-section__titles">Confirm</h2>
          </div>
          <KpField
            v-slot="{ id, describedBy }"
            label="Type DELETE to confirm"
            hint="Case doesn’t matter."
          >
            <input
              :id="id"
              v-model="phrase"
              class="c-input"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              :aria-describedby="describedBy"
            />
          </KpField>
          <KpField
            v-if="!appStore.state.demoMode"
            v-slot="{ id, describedBy, invalid }"
            label="Your password"
            :error="passwordError"
          >
            <input
              :id="id"
              v-model="password"
              class="c-input"
              type="password"
              autocomplete="current-password"
              :aria-describedby="describedBy"
              :aria-invalid="invalid"
            />
          </KpField>
          <p v-if="requestError" class="c-field__helper c-field__helper--error" role="alert">
            <AppIcon name="circle-alert" :size="16" /> {{ requestError }}
          </p>
          <div class="form-actions">
            <RouterLink class="c-button c-button--secondary" to="/app/privacy"
              >Keep my account</RouterLink
            >
            <button
              class="c-button c-button--danger"
              type="submit"
              :disabled="!canDelete || busy"
              :aria-busy="busy"
            >
              {{ busy ? 'Deleting…' : 'Delete account' }}
            </button>
          </div>
        </section>
      </form>

      <aside class="c-note-stack">
        <div class="c-note">
          <h2>Want to keep your receipts?</h2>
          <p>
            Download everything first from
            <RouterLink class="text-link" to="/app/privacy">Privacy</RouterLink>. After deletion we
            can’t restore anything.
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
