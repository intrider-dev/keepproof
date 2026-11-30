<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import EmptyState from '../components/EmptyState.vue'
import KpBadge from '../components/KpBadge.vue'
import KpDialog from '../components/KpDialog.vue'
import KpMenuButton from '../components/KpMenuButton.vue'
import PageHeader from '../components/PageHeader.vue'
import {
  provenanceSentence,
  purchaseTitle,
  remindersSentence,
  ruleSentence,
} from '../lib/deadlines'
import {
  formatDate,
  formatDayMonthYear,
  formatFileSize,
  formatFullDate,
  formatLongDate,
  formatMoney,
} from '../lib/format'
import { minorToDecimal } from '../lib/money'
import {
  deleteOriginalReceipt,
  downloadCalendarEvent,
  downloadClaimPackage,
  openOriginalReceipt,
  readableError,
} from '../lib/purchase-actions'
import { appStore } from '../stores/app'
import type { Deadline } from '../types'

const route = useRoute()
const router = useRouter()
const purchase = computed(() => appStore.purchaseById(String(route.params.id)))
const busy = ref<string | null>(null)
const deleteOpen = ref(false)
const deleteOriginalOpen = ref(false)

const title = computed(() => (purchase.value ? purchaseTitle(purchase.value) : 'Purchase'))
const summary = computed(() => {
  const item = purchase.value
  if (!item) return ''
  return `${item.merchant}, bought ${formatFullDate(item.purchaseDate)} for ${formatMoney(item.totalMinor, item.currency)}`
})

const channels = computed(() => {
  const list = []
  if (appStore.state.preferences.email) list.push('by email')
  if (appStore.state.preferences.inApp) list.push('in the app')
  return list.join(' and ')
})

const remindersFor = (deadline: Deadline): string =>
  deadline.daysLeft < 0
    ? 'This window has closed.'
    : remindersSentence(
        deadline.type === 'return'
          ? appStore.state.preferences.reminderDays
          : appStore.state.preferences.warrantyReminderDays,
        channels.value,
      )

/** Big number for the countdown: days for returns, months for long warranties. */
const countdown = (deadline: Deadline): { value: number; unit: string } => {
  const days = Math.max(deadline.daysLeft, 0)
  if (deadline.type === 'warranty' && days > 62) {
    const months = Math.floor(days / 30.44)
    return { value: months, unit: months === 1 ? 'month left' : 'months left' }
  }
  return { value: days, unit: days === 1 ? 'day left' : 'days left' }
}

// A draft from a receipt is finished on the review screen; a hand-entered one in the form.
const finishLink = computed(() => {
  const item = purchase.value
  if (!item) return '/app/purchases'
  const document = appStore.state.documents.find((candidate) => candidate.purchaseId === item.id)
  return document ? `/app/review/${document.id}` : `/app/purchases/${item.id}/edit`
})

const deadlines = computed(() =>
  [purchase.value?.returnDeadline, purchase.value?.warrantyDeadline].filter(
    (deadline): deadline is Deadline => Boolean(deadline),
  ),
)

interface HistoryEvent {
  date: string
  text: string
}

// History is assembled from timestamps the API already returns; nothing here is guessed.
const history = computed<HistoryEvent[]>(() => {
  const item = purchase.value
  if (!item) return []
  const events: HistoryEvent[] = []
  for (const notification of appStore.state.notifications) {
    if (notification.purchaseId === item.id && notification.createdAt) {
      events.push({ date: notification.createdAt, text: `Reminder sent: ${notification.message}` })
    }
  }
  if (item.activatedAt) {
    events.push({
      date: item.activatedAt,
      text: item.document ? 'You confirmed the details' : 'You added the purchase by hand',
    })
  }
  if (item.document?.processedAt) {
    events.push({ date: item.document.processedAt, text: 'Receipt read' })
  }
  if (item.document && item.createdAt) {
    events.push({ date: item.createdAt, text: 'Receipt uploaded' })
  }
  return events.sort((left, right) => right.date.localeCompare(left.date))
})

const fileKind = computed(() => {
  const mime = purchase.value?.document?.mimeType ?? ''
  if (mime === 'application/pdf') return 'PDF'
  if (mime === 'image/png') return 'PNG'
  return 'JPG'
})

const run = async (key: string, action: () => Promise<void>, fallback: string): Promise<void> => {
  if (busy.value) return
  busy.value = key
  try {
    await action()
  } catch (error) {
    appStore.showToast(readableError(error, fallback), 'danger')
  } finally {
    busy.value = null
  }
}

const addToCalendar = (deadline: Deadline): Promise<void> => {
  const item = purchase.value
  if (!item) return Promise.resolve()
  return run(
    `calendar-${deadline.type}`,
    () => downloadCalendarEvent(item, deadline),
    'The calendar file could not be prepared.',
  )
}

const claim = (): Promise<void> => {
  const item = purchase.value
  if (!item) return Promise.resolve()
  return run('claim', () => downloadClaimPackage(item), 'The claim package could not be prepared.')
}

const onMoreAction = async (action: string): Promise<void> => {
  if (action === 'delete') deleteOpen.value = true
  if (action === 'claim') await claim()
}

const onReceiptAction = async (action: string): Promise<void> => {
  const documentId = purchase.value?.document?.id
  if (!documentId) return
  if (action === 'download') {
    await run(
      'original',
      () => openOriginalReceipt(documentId),
      'The original could not be opened.',
    )
  }
  if (action === 'delete-original') deleteOriginalOpen.value = true
}

const confirmDelete = async (): Promise<void> => {
  const id = purchase.value?.id
  if (!id) return
  await run(
    'delete',
    async () => {
      await appStore.deletePurchase(id)
      deleteOpen.value = false
      await router.push('/app/purchases')
    },
    'The purchase could not be deleted.',
  )
}

const confirmDeleteOriginal = async (): Promise<void> => {
  const documentId = purchase.value?.document?.id
  if (!documentId) return
  await run(
    'delete-original',
    async () => {
      await deleteOriginalReceipt(documentId)
      deleteOriginalOpen.value = false
    },
    'The original file could not be deleted.',
  )
}
</script>

<template>
  <div v-if="purchase" class="purchase-page">
    <PageHeader
      :title="title"
      :summary="summary"
      :back="{ to: '/app/purchases', label: 'Purchases' }"
    >
      <template #actions>
        <RouterLink
          class="c-button c-button--secondary c-button--has-icon"
          :to="`/app/purchases/${purchase.id}/edit`"
        >
          <AppIcon name="pencil" /> Edit
        </RouterLink>
        <KpMenuButton
          label="More actions"
          variant="secondary"
          :actions="[
            { id: 'claim', label: 'Download claim package', icon: 'package' },
            { id: 'delete', label: 'Delete purchase', icon: 'trash-2', danger: true },
          ]"
          @select="onMoreAction"
        />
      </template>
    </PageHeader>

    <div class="l-workspace purchase-page__workspace">
      <div class="purchase-page__main">
        <p v-if="purchase.status === 'draft'" class="c-banner c-banner--attention" role="status">
          <AppIcon name="pencil" />
          <span class="c-banner__body">
            <strong>This purchase is a draft.</strong>
            <span>
              The dates below are a preview. KeepProof starts tracking them and sends reminders once
              you save the purchase.
            </span>
          </span>
          <RouterLink class="c-button c-button--secondary c-button--sm" :to="finishLink">
            Finish
          </RouterLink>
        </p>
        <KpBadge v-else-if="purchase.status === 'needs_review'" tone="attention">
          Waiting for your review
        </KpBadge>

        <div v-if="deadlines.length" class="deadline-pair">
          <section
            v-for="deadline in deadlines"
            :key="deadline.id"
            class="deadline-card"
            :aria-labelledby="`deadline-${deadline.id}`"
          >
            <div class="deadline-card__head">
              <p
                class="deadline-card__count"
                :class="{
                  'deadline-card__count--signal':
                    deadline.type === 'return' && deadline.daysLeft >= 0,
                  'deadline-card__count--closed': deadline.daysLeft < 0,
                }"
              >
                <span class="t-numeric-display">{{ countdown(deadline).value }}</span>
                <span class="t-caption-md">{{
                  deadline.daysLeft < 0 ? 'closed' : countdown(deadline).unit
                }}</span>
              </p>
              <div>
                <p class="t-caption-md t-secondary">
                  {{ deadline.type === 'return' ? 'Return by' : 'Warranty until' }}
                </p>
                <h2 :id="`deadline-${deadline.id}`" class="t-numeric-lg">
                  {{
                    deadline.type === 'return'
                      ? formatLongDate(deadline.dueOn)
                      : formatDayMonthYear(deadline.dueOn)
                  }}
                </h2>
              </div>
            </div>
            <p class="t-body-md t-secondary">
              {{ ruleSentence(purchase, deadline.type) }} {{ provenanceSentence(purchase) }}
            </p>
            <div class="deadline-card__reminders">
              <p class="t-body-md">{{ remindersFor(deadline) }}</p>
              <RouterLink
                v-if="deadline.daysLeft >= 0"
                class="c-button c-button--ghost c-button--sm"
                to="/app/notifications"
              >
                Change
              </RouterLink>
            </div>
            <div class="deadline-card__actions">
              <button
                v-if="deadline.type === 'return'"
                class="c-button c-button--secondary c-button--has-icon"
                type="button"
                :disabled="busy !== null"
                :aria-busy="busy === `calendar-${deadline.type}`"
                @click="addToCalendar(deadline)"
              >
                <AppIcon name="calendar" /> Add to calendar
              </button>
              <button
                v-else
                class="c-button c-button--secondary c-button--has-icon"
                type="button"
                :disabled="busy !== null"
                :aria-busy="busy === 'claim'"
                @click="claim"
              >
                <AppIcon name="shield" /> Claim warranty
              </button>
            </div>
          </section>
        </div>
        <p v-else class="c-banner">
          <AppIcon name="info" />
          <span
            >No return or warranty period yet. Edit the purchase to add one and KeepProof will track
            it.</span
          >
        </p>

        <section class="c-section" aria-labelledby="items-title">
          <h2 id="items-title" class="c-section__title">Items</h2>
          <table class="c-table purchase-items">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" class="is-numeric">Qty</th>
                <th scope="col" class="is-numeric">Price</th>
                <th scope="col">Serial number</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in purchase.items" :key="item.id">
                <td class="t-body-md-strong">{{ item.name }}</td>
                <td class="is-numeric">{{ item.quantity }}</td>
                <td class="is-numeric t-body-md-strong">
                  {{
                    item.unitPriceMinor ? formatMoney(item.unitPriceMinor, purchase.currency) : '—'
                  }}
                </td>
                <td>
                  <span v-if="item.serialNumber">{{ item.serialNumber }}</span>
                  <RouterLink
                    v-else
                    class="purchase-items__add"
                    :to="`/app/purchases/${purchase.id}/edit`"
                  >
                    Add serial number
                  </RouterLink>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="c-section" aria-labelledby="notes-title">
          <div class="c-section__header">
            <h2 id="notes-title" class="c-section__title c-section__titles">Notes</h2>
            <RouterLink
              class="c-button c-button--ghost c-button--sm"
              :to="`/app/purchases/${purchase.id}/edit`"
            >
              Edit
            </RouterLink>
          </div>
          <p v-if="purchase.notes" class="t-body-lg purchase-page__notes">{{ purchase.notes }}</p>
          <p v-else class="t-body-md t-secondary">No notes yet.</p>
        </section>
      </div>

      <aside class="purchase-page__side">
        <section class="c-section" aria-labelledby="receipt-title">
          <div class="c-section__header">
            <h2 id="receipt-title" class="c-section__title c-section__title--sm c-section__titles">
              Receipt
            </h2>
          </div>
          <div v-if="purchase.document" class="receipt-file">
            <AppIcon name="file-text" />
            <span class="receipt-file__text">
              <span class="t-body-md-strong receipt-file__name">{{
                purchase.document.filename
              }}</span>
              <span class="t-caption-md t-secondary">
                {{ fileKind }}, {{ formatFileSize(purchase.document.sizeBytes)
                }}{{
                  purchase.createdAt
                    ? `, added ${formatDate(purchase.createdAt.slice(0, 10), { day: 'numeric', month: 'long' })}`
                    : ''
                }}{{ purchase.document.retainOriginal ? '' : '. Original deleted' }}
              </span>
            </span>
            <KpMenuButton
              v-if="purchase.document.retainOriginal"
              label="Receipt actions"
              size="sm"
              :actions="[
                { id: 'download', label: 'Download original', icon: 'download' },
                {
                  id: 'delete-original',
                  label: 'Delete original file',
                  icon: 'trash-2',
                  danger: true,
                },
              ]"
              @select="onReceiptAction"
            />
          </div>
          <p v-else class="t-body-md t-secondary">Added by hand, no receipt file.</p>
          <div class="c-receipt-panel purchase-page__receipt" aria-label="Receipt summary">
            <div class="c-receipt-paper">
              <div class="c-receipt-paper__group">
                <p class="c-receipt-paper__line">
                  <span>{{ purchase.merchant }}</span>
                </p>
                <p v-if="purchase.orderNumber" class="c-receipt-paper__line">
                  <span>Receipt</span><span>{{ purchase.orderNumber }}</span>
                </p>
                <p class="c-receipt-paper__line">
                  <span>Purchase date</span><span>{{ purchase.purchaseDate }}</span>
                </p>
              </div>
              <div class="c-receipt-paper__group">
                <p class="c-receipt-paper__line"><span>Item</span></p>
                <p
                  v-for="item in purchase.items"
                  :key="item.id"
                  class="c-receipt-paper__line c-receipt-paper__line--plain"
                >
                  <span>{{ item.name }}</span>
                  <span>{{
                    item.unitPriceMinor
                      ? minorToDecimal(item.unitPriceMinor * item.quantity, purchase.currency)
                      : ''
                  }}</span>
                </p>
              </div>
              <div class="c-receipt-paper__group">
                <p class="c-receipt-paper__line">
                  <span>Total {{ purchase.currency }}</span>
                  <span>{{ minorToDecimal(purchase.totalMinor, purchase.currency) }}</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section class="c-section" aria-labelledby="details-title">
          <div class="c-section__header">
            <h2 id="details-title" class="c-section__title c-section__title--sm c-section__titles">
              Details
            </h2>
          </div>
          <dl class="c-details">
            <dt>Receipt number</dt>
            <dd>{{ purchase.orderNumber || '—' }}</dd>
            <dt>Bought in</dt>
            <dd>{{ purchase.country }}</dd>
            <dt>Currency</dt>
            <dd>{{ purchase.currency }}</dd>
            <template v-if="purchase.createdAt">
              <dt>Added</dt>
              <dd>{{ formatDayMonthYear(purchase.createdAt.slice(0, 10)) }}</dd>
            </template>
          </dl>
        </section>

        <section v-if="history.length" class="c-section" aria-labelledby="history-title">
          <div class="c-section__header">
            <h2 id="history-title" class="c-section__title c-section__title--sm c-section__titles">
              History
            </h2>
          </div>
          <ol class="history">
            <li v-for="event in history" :key="`${event.date}-${event.text}`">
              <time class="t-body-sm t-secondary" :datetime="event.date">
                {{ formatDate(event.date.slice(0, 10), { day: 'numeric', month: 'short' }) }}
              </time>
              <span class="t-body-md">{{ event.text }}</span>
            </li>
          </ol>
        </section>
      </aside>
    </div>

    <KpDialog v-model="deleteOpen" title="Delete this purchase?">
      The receipt, both deadlines and their reminders will be removed for everyone in your
      household. This can’t be undone.
      <template #actions="{ close }">
        <button class="c-button c-button--secondary" type="button" data-autofocus @click="close">
          Keep purchase
        </button>
        <button
          class="c-button c-button--danger"
          type="button"
          :disabled="busy === 'delete'"
          :aria-busy="busy === 'delete'"
          @click="confirmDelete"
        >
          Delete purchase
        </button>
      </template>
    </KpDialog>

    <KpDialog v-model="deleteOriginalOpen" title="Delete the original file?">
      KeepProof keeps the details you confirmed and both deadlines. The receipt file itself is
      removed from storage and can’t be downloaded again.
      <template #actions="{ close }">
        <button class="c-button c-button--secondary" type="button" data-autofocus @click="close">
          Keep the file
        </button>
        <button
          class="c-button c-button--danger"
          type="button"
          :disabled="busy === 'delete-original'"
          @click="confirmDeleteOriginal"
        >
          Delete file
        </button>
      </template>
    </KpDialog>
  </div>

  <div v-else class="purchase-page">
    <PageHeader title="Purchase not found" :back="{ to: '/app/purchases', label: 'Purchases' }" />
    <EmptyState
      title="This purchase isn’t here"
      description="It may have been deleted, or it belongs to another household."
    >
      <RouterLink class="c-button c-button--secondary" to="/app/purchases"
        >Go to purchases</RouterLink
      >
    </EmptyState>
  </div>
</template>
