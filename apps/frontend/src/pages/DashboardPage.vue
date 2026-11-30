<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import DeadlineScale from '../components/DeadlineScale.vue'
import DeadlineTicket from '../components/DeadlineTicket.vue'
import EmptyState from '../components/EmptyState.vue'
import FileDrop from '../components/FileDrop.vue'
import KpBadge from '../components/KpBadge.vue'
import LedgerRow from '../components/LedgerRow.vue'
import { todayIso } from '../lib/dates'
import { closedEntries, deadlineEntries, openEntries } from '../lib/deadlines'
import { countWord, formatDate, formatLongDate, pluralize } from '../lib/format'
import {
  downloadCalendarEvent,
  downloadClaimPackage,
  openOriginalReceipt,
  readableError,
} from '../lib/purchase-actions'
import { useReceiptUpload } from '../lib/receipt-upload'
import { appStore } from '../stores/app'

const loading = ref(false)
const loadError = ref(false)
const ledgerView = ref<'upcoming' | 'closed'>('upcoming')
const receiptUpload = useReceiptUpload()

const today = computed(() => todayIso(appStore.state.user.timezone))
const entries = computed(() => deadlineEntries(appStore.state.purchases))
const upcoming = computed(() => openEntries(entries.value))
const closed = computed(() => closedEntries(entries.value))
const nearest = computed(() => upcoming.value[0])
const ledger = computed(() => (ledgerView.value === 'upcoming' ? upcoming.value : closed.value))
const hasPurchases = computed(() => appStore.state.purchases.length > 0)

const headline = computed(() => {
  const soon = upcoming.value.filter((entry) => entry.deadline.daysLeft <= 7)
  const returns = soon.filter((entry) => entry.kind === 'return').length
  const warranties = soon.length - returns
  if (returns)
    return `${countWord(returns)} ${returns === 1 ? 'return closes' : 'returns close'} this week`
  if (warranties)
    return `${countWord(warranties)} ${warranties === 1 ? 'warranty ends' : 'warranties end'} this week`
  return upcoming.value.length ? 'Nothing closes this week' : 'Nothing open right now'
})

const mobileSummary = computed(
  () => `${headline.value.replace('this week', 'in the next 7 days')}.`,
)

const storedReceipts = computed(
  () => appStore.state.purchases.filter((purchase) => purchase.document?.retainOriginal).length,
)

const reviewDocument = computed(() => appStore.reviewDocuments.value[0])
const reviewFields = computed(() =>
  (reviewDocument.value?.fields ?? []).filter((field) => field.key !== 'currency'),
)
const fieldsToCheck = computed(() =>
  reviewFields.value.filter(
    (field) => field.found === false || field.confidence < 0.9 || field.errors.length > 0,
  ),
)
const reviewTitle = computed(() => {
  const merchant = reviewDocument.value?.fields.find((field) => field.key === 'merchant')?.value
  return merchant ? `${merchant} receipt` : (reviewDocument.value?.filename ?? 'Receipt')
})
const reviewSummary = computed(() => {
  const read =
    reviewFields.value.length - fieldsToCheck.value.filter((field) => field.found === false).length
  const toCheck = fieldsToCheck.value
  if (!toCheck.length) return `${pluralize(read, 'field')} read. Everything looks clear.`
  const names = toCheck.map((field) => field.label.toLowerCase())
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
  return `${pluralize(read, 'field')} read. Check the ${toCheck.length === 1 ? 'one' : toCheck.length} in yellow: ${list}.`
})

const load = async (force = false): Promise<void> => {
  loadError.value = false
  loading.value = true
  try {
    await appStore.refreshWorkspace(force ? 0 : undefined)
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})

const runTicketAction = async (action: 'calendar' | 'claim' | 'original'): Promise<void> => {
  const entry = nearest.value
  if (!entry) return
  try {
    if (action === 'calendar') await downloadCalendarEvent(entry.purchase, entry.deadline)
    else if (action === 'claim') await downloadClaimPackage(entry.purchase)
    else await openOriginalReceipt(entry.purchase.document?.id)
  } catch (error) {
    appStore.showToast(readableError(error, 'The download could not be prepared.'), 'danger')
  }
}
</script>

<template>
  <div class="overview">
    <div v-if="loadError && !hasPurchases" class="overview__state">
      <EmptyState
        kind="error"
        heading-level="h1"
        title="Couldn’t load your deadlines"
        description="Check your connection. Nothing is lost: your purchases and reminders are saved, and we’ll retry when you’re back online."
        @retry="load(true)"
      />
    </div>

    <div v-else-if="loading && !hasPurchases" class="overview__loading" aria-busy="true">
      <span class="sr-only" role="status">Loading your deadlines</span>
      <span class="c-skeleton c-skeleton--block overview__skeleton-title"></span>
      <span class="c-skeleton overview__skeleton-ticket"></span>
      <span class="c-skeleton c-skeleton--line"></span>
      <span class="c-skeleton c-skeleton--line"></span>
      <span class="c-skeleton c-skeleton--line"></span>
    </div>

    <div v-else-if="!hasPurchases" class="overview__empty l-workspace l-workspace--halves">
      <EmptyState
        heading-level="h1"
        title="Nothing to track yet"
        description="Drop your first receipt. KeepProof works out the last day you can return the item and how long the warranty lasts, then reminds you before each date."
      />
      <FileDrop
        :busy="receiptUpload.busy.value"
        busy-label="Reading the receipt… usually under a minute"
        :file-name="receiptUpload.fileName.value"
        :error="receiptUpload.error.value"
        @select="receiptUpload.upload"
        @reject="receiptUpload.reject"
      />
    </div>

    <template v-else>
      <header class="overview__headline">
        <h1 class="overview__title">
          <span class="overview__title-wide">{{ headline }}</span>
          <span class="overview__title-compact">This week</span>
        </h1>
        <p class="overview__title-summary">{{ mobileSummary }}</p>
        <ul class="overview__summary">
          <li class="t-body-md-strong">{{ formatLongDate(today) }}</li>
          <li class="t-body-md t-secondary">{{ pluralize(upcoming.length, 'active deadline') }}</li>
          <li class="t-body-md t-secondary">
            {{ pluralize(storedReceipts, 'receipt') }} stored privately
          </li>
        </ul>
      </header>

      <p v-if="loadError" class="c-banner c-banner--critical overview__stale" role="alert">
        Couldn’t refresh just now. You’re seeing what was loaded earlier.
        <button class="c-button c-button--link" type="button" @click="load(true)">Try again</button>
      </p>

      <DeadlineTicket
        v-if="nearest"
        :entry="nearest"
        @calendar="runTicketAction('calendar')"
        @claim="runTicketAction('claim')"
        @original="runTicketAction('original')"
      />

      <DeadlineScale class="overview__scale" :entries="upcoming" :today="today" />

      <div class="l-workspace overview__lower">
        <section class="overview__ledger" aria-labelledby="ledger-title">
          <div class="overview__ledger-header">
            <h2 id="ledger-title" class="t-heading-lg">All deadlines</h2>
            <div class="c-tabs" role="tablist" aria-label="Deadline status">
              <button
                id="ledger-tab-upcoming"
                class="c-tab"
                type="button"
                role="tab"
                :aria-selected="ledgerView === 'upcoming'"
                aria-controls="ledger-panel"
                :tabindex="ledgerView === 'upcoming' ? 0 : -1"
                @click="ledgerView = 'upcoming'"
                @keydown.right.prevent="ledgerView = 'closed'"
                @keydown.left.prevent="ledgerView = 'closed'"
              >
                Upcoming <span class="c-tab__count">{{ upcoming.length }}</span>
              </button>
              <button
                id="ledger-tab-closed"
                class="c-tab"
                type="button"
                role="tab"
                :aria-selected="ledgerView === 'closed'"
                aria-controls="ledger-panel"
                :tabindex="ledgerView === 'closed' ? 0 : -1"
                @click="ledgerView = 'closed'"
                @keydown.right.prevent="ledgerView = 'upcoming'"
                @keydown.left.prevent="ledgerView = 'upcoming'"
              >
                Closed <span class="c-tab__count">{{ closed.length }}</span>
              </button>
            </div>
          </div>
          <div id="ledger-panel" role="tabpanel" :aria-labelledby="`ledger-tab-${ledgerView}`">
            <ol v-if="ledger.length" class="c-ledger">
              <LedgerRow
                v-for="entry in ledger.slice(0, 5)"
                :key="entry.deadline.id"
                :entry="entry"
                :today="today"
              />
            </ol>
            <p v-else class="overview__ledger-empty t-body-md t-secondary">
              {{ ledgerView === 'upcoming' ? 'No open deadlines.' : 'Nothing has closed yet.' }}
            </p>
            <RouterLink
              v-if="ledger.length"
              class="c-button c-button--ghost overview__show-all"
              to="/app/deadlines"
            >
              Show all
              {{
                pluralize(ledger.length, ledgerView === 'upcoming' ? 'deadline' : 'closed deadline')
              }}
            </RouterLink>
          </div>
        </section>

        <aside class="overview__side">
          <section v-if="reviewDocument" class="overview__card" aria-labelledby="review-title">
            <div class="overview__card-header">
              <h2 id="review-title" class="t-heading-md">Needs your review</h2>
              <KpBadge tone="attention">
                {{ pluralize(appStore.reviewDocuments.value.length, 'receipt') }}
              </KpBadge>
            </div>
            <div class="overview__review-file">
              <span class="overview__review-thumb" aria-hidden="true"></span>
              <span class="overview__review-text">
                <span class="t-body-md-strong">{{ reviewTitle }}</span>
                <span v-if="reviewDocument.createdAt" class="t-body-sm t-secondary">
                  Uploaded
                  {{
                    formatDate(reviewDocument.createdAt.slice(0, 10), {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })
                  }}
                </span>
              </span>
            </div>
            <ol class="overview__field-bars" aria-hidden="true">
              <li
                v-for="field in reviewFields"
                :key="field.key"
                :class="{ 'is-check': fieldsToCheck.includes(field) }"
              ></li>
            </ol>
            <p class="t-body-sm t-secondary">{{ reviewSummary }}</p>
            <RouterLink
              class="c-button c-button--secondary c-button--block"
              :to="`/app/review/${reviewDocument.id}`"
            >
              Review receipt
            </RouterLink>
          </section>

          <section class="overview__card" aria-labelledby="privacy-title">
            <h2 id="privacy-title" class="t-heading-md">Private by default</h2>
            <dl class="overview__privacy">
              <div>
                <dt>Text recognition</dt>
                <dd><KpBadge tone="positive" class="c-badge--quiet">On our servers</KpBadge></dd>
              </div>
              <div>
                <dt>External AI</dt>
                <dd><KpBadge class="c-badge--quiet">Off by default</KpBadge></dd>
              </div>
              <div>
                <dt>Original receipts</dt>
                <dd>
                  <KpBadge class="c-badge--quiet">{{ storedReceipts }} stored</KpBadge>
                </dd>
              </div>
            </dl>
            <RouterLink
              class="c-button c-button--secondary overview__privacy-link"
              to="/app/privacy"
            >
              Export or delete data
            </RouterLink>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>
