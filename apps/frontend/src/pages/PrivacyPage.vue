<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import KpField from '../components/KpField.vue'
import PageHeader from '../components/PageHeader.vue'
import { ApiProblem, apiDownload, apiRequest } from '../lib/api'
import { downloadBlob, downloadTextFile } from '../lib/download'
import { formatFileSize, pluralize } from '../lib/format'
import { appStore } from '../stores/app'

const exporting = ref(false)
const exportPassword = ref('')
const exportError = ref('')

const originals = computed(() =>
  appStore.state.purchases.filter((purchase) => purchase.document?.retainOriginal),
)
const originalsSize = computed(() =>
  originals.value.reduce((sum, purchase) => sum + (purchase.document?.sizeBytes ?? 0), 0),
)

const exportAccount = async (): Promise<void> => {
  if (exporting.value) return
  exportError.value = ''
  if (!appStore.state.demoMode && !exportPassword.value) {
    exportError.value = 'Enter your password to download everything.'
    return
  }
  exporting.value = true
  try {
    if (appStore.state.demoMode) {
      const data = {
        generated_at: new Date().toISOString(),
        demo_notice: 'Synthetic local demo data',
        account: appStore.state.user,
        memberships: appStore.state.members,
        purchases: appStore.state.purchases,
        notification_preferences: appStore.state.preferences,
      }
      downloadTextFile(
        'keepproof-demo-export.json',
        JSON.stringify(data, null, 2),
        'application/json',
      )
      appStore.showToast('Your sample data was downloaded.')
      return
    }
    // Export needs a fresh password check; the archive is streamed straight to the browser.
    await apiRequest('/auth/confirm-password', {
      method: 'POST',
      body: JSON.stringify({ password: exportPassword.value }),
    })
    const archive = await apiDownload('/account/export')
    downloadBlob('keepproof-account-export.zip', archive)
    exportPassword.value = ''
    appStore.showToast('Everything was downloaded as a ZIP.')
  } catch (error) {
    exportError.value =
      error instanceof ApiProblem ? error.problem.detail : 'The export could not be prepared.'
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="settings-page">
    <PageHeader
      title="Privacy"
      summary="Your receipts are private to your household. Here is what we store and what you can change."
    />

    <div class="l-workspace">
      <div class="settings-page__main">
        <section class="c-section" aria-labelledby="recognition-title">
          <div class="c-section__header">
            <h2 id="recognition-title" class="c-section__title c-section__titles">
              Text recognition
            </h2>
          </div>
          <p class="privacy-fact">
            <AppIcon name="scan-text" />
            <span>
              Receipts are read on our servers. Sending a hard-to-read receipt to an external AI
              service is off by default; you can allow it for a single upload on
              <RouterLink class="text-link" to="/app/purchases/new">Add a purchase</RouterLink>.
              Only the recognised text is sent, with card numbers and contact details removed. The
              image never leaves KeepProof.
            </span>
          </p>
        </section>

        <section class="c-section" aria-labelledby="originals-title">
          <div class="c-section__header">
            <h2 id="originals-title" class="c-section__title c-section__titles">Original files</h2>
          </div>
          <p class="privacy-fact">
            <AppIcon name="file-text" />
            <span>
              {{ pluralize(originals.length, 'original receipt file') }} stored{{
                originals.length ? `, ${formatFileSize(originalsSize)}` : ''
              }}. To keep only the details you confirmed, delete an original from its purchase page.
              The deadlines stay.
            </span>
          </p>
        </section>

        <section class="c-section" aria-labelledby="data-title">
          <div class="c-section__header">
            <h2 id="data-title" class="c-section__title c-section__titles">Your data</h2>
          </div>
          <form class="settings-inline-form" novalidate @submit.prevent="exportAccount">
            <KpField
              v-if="!appStore.state.demoMode"
              v-slot="{ id, describedBy, invalid }"
              label="Your password"
              hint="We ask again before anything leaves your account."
              :error="exportError"
            >
              <input
                :id="id"
                v-model="exportPassword"
                class="c-input"
                type="password"
                autocomplete="current-password"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <button
              class="c-button c-button--secondary c-button--has-icon"
              type="submit"
              :disabled="exporting"
              :aria-busy="exporting"
            >
              <AppIcon :name="exporting ? 'loader-circle' : 'download'" />
              {{
                exporting
                  ? 'Preparing…'
                  : appStore.state.demoMode
                    ? 'Download sample data (JSON)'
                    : 'Download everything (ZIP)'
              }}
            </button>
          </form>
          <p
            v-if="appStore.state.demoMode && exportError"
            class="c-field__helper c-field__helper--error"
            role="alert"
          >
            {{ exportError }}
          </p>
          <p class="t-body-md t-secondary">
            Purchases, deadlines and settings as JSON, receipts as their original files.
          </p>
        </section>

        <section class="c-section" aria-labelledby="delete-title">
          <div class="c-section__header">
            <h2 id="delete-title" class="c-section__title c-section__titles">Delete account</h2>
          </div>
          <p class="t-body-md t-secondary">
            Deletes your account and, if you are the only member, the household with all receipts.
          </p>
          <div>
            <RouterLink class="c-button c-button--danger" to="/app/privacy/delete"
              >Delete account…</RouterLink
            >
          </div>
        </section>
      </div>

      <aside class="c-note-stack">
        <div class="c-note">
          <h2>What we never do</h2>
          <p>We don’t sell data, show ads or train models on your receipts.</p>
        </div>
      </aside>
    </div>
  </div>
</template>
