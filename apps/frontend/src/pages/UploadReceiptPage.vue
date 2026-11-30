<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon, { type IconName } from '../components/AppIcon.vue'
import FileDrop from '../components/FileDrop.vue'
import KpMenuButton from '../components/KpMenuButton.vue'
import KpSwitch from '../components/KpSwitch.vue'
import PageHeader from '../components/PageHeader.vue'
import { todayIso } from '../lib/dates'
import { readableError, retryReceiptProcessing } from '../lib/purchase-actions'
import { useReceiptUpload } from '../lib/receipt-upload'
import { appStore } from '../stores/app'
import type { Purchase } from '../types'

const receiptUpload = useReceiptUpload()
const allowExternalAi = ref(false)
const retrying = ref<string | null>(null)

const onSelect = (file: File): void => {
  void receiptUpload.upload(file, allowExternalAi.value)
}

const useSample = async (): Promise<void> => {
  if (appStore.state.demoMode) {
    onSelect(new File(['sample'], 'northstar-receipt.png', { type: 'image/png' }))
    return
  }
  try {
    const response = await fetch('/demo/northstar-receipt.png')
    if (!response.ok) throw new Error('unavailable')
    const blob = await response.blob()
    onSelect(new File([blob], 'northstar-receipt.png', { type: 'image/png' }))
  } catch {
    receiptUpload.reject(
      'The sample receipt is not available',
      'Choose a receipt file from your device instead.',
    )
  }
}

interface UploadRow {
  purchase: Purchase
  name: string
  status: string
  icon: IconName
  tone: 'processing' | 'failed' | 'ready'
  to?: string
}

// Uploads from today, newest first, with the state of their receipt processing.
const uploadedToday = computed<UploadRow[]>(() => {
  const today = todayIso(appStore.state.user.timezone)
  return appStore.state.purchases
    .filter((purchase) => purchase.documentName && purchase.createdAt?.slice(0, 10) === today)
    .map((purchase): UploadRow => {
      const state =
        purchase.document?.state ?? (purchase.status === 'needs_review' ? 'needs_review' : 'ready')
      const name = purchase.documentName ?? purchase.merchant
      if (state === 'failed' || state === 'quarantined') {
        return {
          purchase,
          name,
          status:
            state === 'quarantined'
              ? 'This file was set aside for safety. Upload a clean copy.'
              : 'Couldn’t read the text. Try a sharper photo.',
          icon: 'circle-alert',
          tone: 'failed',
        }
      }
      if (state === 'needs_review') {
        const document = appStore.state.documents.find(
          (candidate) => candidate.purchaseId === purchase.id,
        )
        const found = document?.fields.filter((field) => field.found !== false).length
        const total = document?.fields.length
        return {
          purchase,
          name,
          status:
            found !== undefined && total
              ? `Ready to check. ${found} of ${total} details found.`
              : 'Ready to check.',
          icon: 'file-text',
          tone: 'ready',
          to: document ? `/app/review/${document.id}` : undefined,
        }
      }
      if (state === 'ready') {
        return {
          purchase,
          name,
          status: 'Saved. Deadlines are active.',
          icon: 'circle-check',
          tone: 'ready',
          to: `/app/purchases/${purchase.id}`,
        }
      }
      return {
        purchase,
        name,
        status: 'Reading the receipt… usually under a minute',
        icon: 'loader-circle',
        tone: 'processing',
      }
    })
})

const retry = async (row: UploadRow): Promise<void> => {
  if (!row.purchase.document) return
  retrying.value = row.purchase.id
  try {
    await retryReceiptProcessing(row.purchase.document.id)
  } catch (error) {
    appStore.showToast(readableError(error, 'The receipt could not be queued again.'), 'danger')
  } finally {
    retrying.value = null
  }
}

const onRowAction = async (row: UploadRow, action: string): Promise<void> => {
  if (action !== 'delete') return
  try {
    await appStore.deletePurchase(row.purchase.id)
  } catch (error) {
    appStore.showToast(readableError(error, 'The upload could not be deleted.'), 'danger')
  }
}
</script>

<template>
  <div class="add-purchase">
    <PageHeader
      title="Add a purchase"
      :back="{ to: '/app/purchases', label: 'Purchases' }"
      aside="Upload the receipt. We read the store, date, total and return terms, and you check them on the next screen."
    />

    <div class="l-workspace add-purchase__workspace">
      <div class="add-purchase__main">
        <FileDrop
          :busy="receiptUpload.busy.value"
          busy-label="Reading the receipt… usually under a minute"
          :file-name="receiptUpload.fileName.value"
          :error="receiptUpload.error.value"
          @select="onSelect"
          @reject="receiptUpload.reject"
        />
        <p class="add-purchase__sample t-body-sm t-secondary">
          No receipt at hand?
          <button
            class="c-button c-button--link"
            type="button"
            :disabled="receiptUpload.busy.value"
            @click="useSample"
          >
            Try the sample receipt
          </button>
        </p>

        <section v-if="uploadedToday.length" class="c-section" aria-labelledby="uploaded-today">
          <div class="c-section__header">
            <h2 id="uploaded-today" class="c-section__title c-section__title--sm">
              Uploaded today
            </h2>
          </div>
          <ul class="c-file-list">
            <li
              v-for="row in uploadedToday"
              :key="row.purchase.id"
              class="c-file-item"
              :class="`c-file-item--${row.tone}`"
            >
              <AppIcon :name="row.icon" />
              <span class="c-file-item__text">
                <RouterLink v-if="row.to" class="c-file-item__name text-link" :to="row.to">
                  {{ row.name }}
                </RouterLink>
                <span v-else class="c-file-item__name">{{ row.name }}</span>
                <span class="c-file-item__status">{{ row.status }}</span>
              </span>
              <button
                v-if="row.tone === 'failed' && row.purchase.document"
                class="c-button c-button--ghost c-button--sm"
                type="button"
                :aria-busy="retrying === row.purchase.id"
                :disabled="retrying === row.purchase.id"
                @click="retry(row)"
              >
                Retry
              </button>
              <KpMenuButton
                :label="`More actions for ${row.name}`"
                :actions="[{ id: 'delete', label: 'Delete upload', icon: 'trash-2', danger: true }]"
                @select="onRowAction(row, $event)"
              />
            </li>
          </ul>
        </section>
      </div>

      <aside class="add-purchase__side">
        <section class="c-section" aria-labelledby="next-steps">
          <div class="c-section__header">
            <h2 id="next-steps" class="c-section__title c-section__title--sm">What happens next</h2>
          </div>
          <ol class="add-purchase__steps t-body-md">
            <li>We read the receipt. Usually under a minute; you can leave this page.</li>
            <li>You check the details. Anything we weren’t sure about is marked.</li>
            <li>We track the return and warranty dates and remind you before they close.</li>
          </ol>
        </section>

        <section class="c-section" aria-labelledby="upload-privacy">
          <div class="c-section__header">
            <h2 id="upload-privacy" class="c-section__title c-section__title--sm">Privacy</h2>
          </div>
          <KpSwitch
            v-model="allowExternalAi"
            label="Use an external service for hard-to-read receipts"
            described-by="external-ai-note"
          />
          <p id="external-ai-note" class="t-body-md t-secondary">
            {{ allowExternalAi ? 'On for the next upload.' : 'Off by default.' }}
            Text recognition runs on our servers; with this on, only the recognised text of a faint
            receipt is sent to an external AI service, with card numbers and contact details
            removed. The image never leaves KeepProof.
          </p>
        </section>
      </aside>
    </div>
  </div>
</template>
