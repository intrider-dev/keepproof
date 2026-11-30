<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import EmptyState from '../components/EmptyState.vue'
import PageHeader from '../components/PageHeader.vue'
import ReviewField from '../components/ReviewField.vue'
import { ApiProblem } from '../lib/api'
import { addPeriod } from '../lib/dates'
import { remindersSentence } from '../lib/deadlines'
import { formatDate, formatShortWeekday, pluralize } from '../lib/format'
import { minorToDecimal } from '../lib/money'
import { openOriginalReceipt, readableError } from '../lib/purchase-actions'
import { appStore } from '../stores/app'
import type { ExtractionField } from '../types'
import { validateExtraction, type ValidationErrors } from '../validation'

const route = useRoute()
const router = useRouter()
const document = computed(() => appStore.documentById(String(route.params.documentId)))
const values = reactive<Record<string, string>>({})
const errors = ref<ValidationErrors>({})
const busy = ref<'save' | 'draft' | null>(null)
const requestError = ref('')
const activeKey = ref<ExtractionField['key']>('total')

for (const field of document.value?.fields ?? []) values[field.key] = field.value

// Reopening a saved draft continues from the values the person already corrected.
const draft = computed(() => {
  const purchase = document.value ? appStore.purchaseById(document.value.purchaseId) : undefined
  return purchase?.status === 'draft' ? purchase : undefined
})
if (draft.value) {
  const purchase = draft.value
  values.merchant = purchase.merchant
  values.purchaseDate = purchase.purchaseDate
  values.orderNumber = purchase.orderNumber
  values.currency = purchase.currency
  values.total = minorToDecimal(purchase.totalMinor, purchase.currency)
  values.country = purchase.countryCode ?? values.country ?? ''
  values.itemName = purchase.items[0]?.name ?? values.itemName ?? ''
  values.returnPeriod =
    purchase.returnTerms?.unit === 'days' ? String(purchase.returnTerms.quantity) : ''
  values.warrantyPeriod =
    purchase.warrantyTerms?.unit === 'months' ? String(purchase.warrantyTerms.quantity) : ''
}

const fieldFor = (key: ExtractionField['key']): ExtractionField | undefined =>
  document.value?.fields.find((field) => field.key === key)

const needsCheck = (field: ExtractionField): boolean =>
  field.found === false || field.confidence < 0.9 || field.errors.length > 0

const confidentCount = computed(
  () => document.value?.fields.filter((field) => !needsCheck(field)).length ?? 0,
)
const total = computed(() => document.value?.fields.length ?? 0)
const toCheck = computed(() => document.value?.fields.filter(needsCheck) ?? [])

const headerAside = computed(() => {
  if (!toCheck.value.length)
    return `All ${total.value} details came straight from the receipt. Check them once, then save.`
  const names = toCheck.value.map((field) => field.label.toLowerCase())
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
  return `${confidentCount.value} of ${total.value} details came straight from the receipt. Check the ${list}, then save.`
})

// Receipt lines rebuilt from what was read; focusing a field highlights its line.
const receiptGroups = computed(() => [
  [
    { key: 'merchant', label: values.merchant || 'Store', value: '' },
    { key: 'orderNumber', label: 'Receipt', value: values.orderNumber },
    { key: 'purchaseDate', label: 'Purchase date', value: values.purchaseDate },
  ],
  [{ key: 'itemName', label: values.itemName || 'Item', value: '' }],
  [{ key: 'total', label: `Total ${values.currency ?? ''}`.trim(), value: values.total }],
  [
    {
      key: 'returnPeriod',
      label: 'Returns accepted within',
      value: values.returnPeriod ? pluralize(Number(values.returnPeriod), 'day') : '—',
    },
    {
      key: 'warrantyPeriod',
      label: 'Limited warranty',
      value: values.warrantyPeriod ? pluralize(Number(values.warrantyPeriod), 'month') : '—',
    },
  ],
])

const activeField = computed(() => fieldFor(activeKey.value))

const wholeNumber = (value: string | undefined): number | undefined => {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

// Preview only: the deadline engine recalculates on save and its result is authoritative.
const preview = computed(() => {
  const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(values.purchaseDate ?? '')
    ? values.purchaseDate
    : undefined
  const returnDays = wholeNumber(values.returnPeriod)
  const warrantyMonths = wholeNumber(values.warrantyPeriod)
  const date = purchaseDate ? formatDate(purchaseDate, { day: 'numeric', month: 'long' }) : ''
  return {
    returnBy: purchaseDate && returnDays ? addPeriod(purchaseDate, returnDays, 'days') : undefined,
    returnRule:
      purchaseDate && returnDays
        ? `${pluralize(returnDays, 'day')} after ${date}. ${remindersSentence(appStore.state.preferences.reminderDays, '')}.`
        : 'Add the return window to get a date.',
    warrantyUntil:
      purchaseDate && warrantyMonths
        ? addPeriod(purchaseDate, warrantyMonths, 'months')
        : undefined,
    warrantyRule:
      purchaseDate && warrantyMonths
        ? `${pluralize(warrantyMonths, 'month')} from ${date}. ${remindersSentence(appStore.state.preferences.warrantyReminderDays, '')}.`
        : 'Add the warranty period to get a date.',
  }
})

const submit = async (asDraft = false): Promise<void> => {
  if (busy.value || !document.value) return
  errors.value = validateExtraction(values)
  if (Object.keys(errors.value).length) {
    await nextTick()
    globalThis.document.querySelector<HTMLElement>('.c-review-field [aria-invalid="true"]')?.focus()
    return
  }

  busy.value = asDraft ? 'draft' : 'save'
  requestError.value = ''
  try {
    const purchaseId = await appStore.confirmExtraction(document.value.id, values, {
      draft: asDraft,
    })
    await router.push(asDraft ? '/app/purchases' : `/app/purchases/${purchaseId}`)
  } catch (error) {
    requestError.value =
      error instanceof ApiProblem
        ? error.problem.detail
        : error instanceof Error
          ? error.message
          : 'The purchase could not be saved.'
  } finally {
    busy.value = null
  }
}

const openOriginal = async (): Promise<void> => {
  try {
    await openOriginalReceipt(document.value?.id)
  } catch (error) {
    appStore.showToast(readableError(error, 'The original could not be opened.'), 'danger')
  }
}
</script>

<template>
  <div v-if="!document" class="review-page">
    <PageHeader
      title="Check what we read"
      :back="{ to: '/app/purchases/new', label: 'Add purchase' }"
    />
    <EmptyState
      title="This receipt is not waiting for review"
      description="It may already be saved, or it belongs to another household. Upload it again if you still need it."
    >
      <RouterLink class="c-button c-button--secondary" to="/app/purchases"
        >Go to purchases</RouterLink
      >
    </EmptyState>
  </div>

  <div v-else class="review-page">
    <PageHeader
      title="Check what we read"
      :back="{ to: '/app/dashboard', label: 'Cancel and go back' }"
      :aside="headerAside"
    />

    <div class="l-workspace l-workspace--review review-page__workspace">
      <section class="c-receipt-panel review-page__receipt" aria-label="Receipt">
        <div class="c-receipt-panel__header">
          <p class="c-receipt-panel__name t-body-md-strong">{{ document.filename }}</p>
          <button
            class="c-button c-button--ghost c-button--sm c-button--has-icon"
            type="button"
            @click="openOriginal"
          >
            <AppIcon name="external-link" :size="16" /> Open original
          </button>
        </div>
        <div class="c-receipt-paper" aria-hidden="true">
          <div v-for="(group, index) in receiptGroups" :key="index" class="c-receipt-paper__group">
            <p
              v-for="line in group"
              :key="line.key"
              class="c-receipt-paper__line"
              :class="{ 'c-receipt-paper__line--active': line.key === activeKey }"
            >
              <span>{{ line.label }}</span
              ><span>{{ line.value }}</span>
            </p>
          </div>
        </div>
        <p v-if="activeField" class="c-receipt-panel__legend">
          <span class="c-receipt-panel__swatch"></span>
          {{
            activeField.found === false
              ? `No ${activeField.label.toLowerCase()} on this receipt.`
              : `${activeField.source}, used for the ${activeField.label.toLowerCase()}.`
          }}
          Click any field to see its line.
        </p>
      </section>

      <form class="review-page__form" novalidate @submit.prevent="submit()">
        <p v-if="draft" class="c-banner" role="status">
          <AppIcon name="pencil" />
          <span>You saved this as a draft. Nothing is tracked until you save the purchase.</span>
        </p>
        <section class="c-section" aria-labelledby="review-purchase">
          <div class="c-section__header">
            <h2 id="review-purchase" class="c-section__title">Purchase</h2>
          </div>
          <div class="form-grid">
            <ReviewField
              v-if="fieldFor('merchant')"
              v-model="values.merchant"
              :field="fieldFor('merchant')!"
              :error="errors.merchant"
              @focus="activeKey = $event"
            />
            <ReviewField
              v-if="fieldFor('purchaseDate')"
              v-model="values.purchaseDate"
              :field="fieldFor('purchaseDate')!"
              :error="errors.purchaseDate"
              @focus="activeKey = $event"
            />
            <ReviewField
              v-if="fieldFor('total')"
              v-model="values.total"
              :field="fieldFor('total')!"
              :error="errors.total || errors.currency"
              :unit="values.currency"
              @focus="activeKey = $event"
            />
            <ReviewField
              v-if="fieldFor('orderNumber')"
              v-model="values.orderNumber"
              :field="fieldFor('orderNumber')!"
              @focus="activeKey = $event"
            />
            <ReviewField
              v-if="fieldFor('itemName')"
              v-model="values.itemName"
              :field="fieldFor('itemName')!"
              :error="errors.itemName"
              @focus="activeKey = $event"
            />
            <ReviewField
              v-if="fieldFor('country')"
              v-model="values.country"
              :field="fieldFor('country')!"
              :error="errors.country"
              @focus="activeKey = $event"
            />
          </div>
        </section>

        <section class="c-section" aria-labelledby="review-deadlines">
          <div class="c-section__header">
            <div class="c-section__titles">
              <h2 id="review-deadlines" class="c-section__title">Deadlines</h2>
              <p class="c-section__description">
                Counted from the day after purchase, as most stores do.
              </p>
            </div>
          </div>
          <div class="form-grid">
            <ReviewField
              v-if="fieldFor('returnPeriod')"
              v-model="values.returnPeriod"
              :field="fieldFor('returnPeriod')!"
              :error="errors.returnPeriod"
              unit="days"
              @focus="activeKey = $event"
            />
            <ReviewField
              v-if="fieldFor('warrantyPeriod')"
              v-model="values.warrantyPeriod"
              :field="fieldFor('warrantyPeriod')!"
              :error="errors.warrantyPeriod"
              unit="months"
              @focus="activeKey = $event"
            />
          </div>
        </section>

        <section class="track-card" aria-labelledby="track-title">
          <h2 id="track-title" class="t-heading-md">KeepProof will track</h2>
          <div class="track-card__dates" aria-live="polite">
            <div>
              <p class="t-body-sm t-secondary">Return by</p>
              <p class="t-numeric-lg">
                {{ preview.returnBy ? formatShortWeekday(preview.returnBy) : '—' }}
              </p>
              <p class="t-body-sm t-secondary">{{ preview.returnRule }}</p>
            </div>
            <div>
              <p class="t-body-sm t-secondary">Warranty until</p>
              <p class="t-numeric-lg">
                {{
                  preview.warrantyUntil
                    ? formatDate(preview.warrantyUntil, {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })
                    : '—'
                }}
              </p>
              <p class="t-body-sm t-secondary">{{ preview.warrantyRule }}</p>
            </div>
          </div>
          <p v-if="requestError" class="c-field__helper c-field__helper--error" role="alert">
            <AppIcon name="circle-alert" :size="16" /> {{ requestError }}
          </p>
          <div class="track-card__footer">
            <p class="t-body-sm t-secondary">You can change any of this later.</p>
            <button
              class="c-button c-button--ghost"
              type="button"
              :disabled="busy !== null"
              :aria-busy="busy === 'draft'"
              @click="submit(true)"
            >
              {{ busy === 'draft' ? 'Saving…' : 'Save as draft' }}
            </button>
            <button
              class="c-button c-button--primary"
              type="submit"
              :disabled="busy !== null"
              :aria-busy="busy === 'save'"
            >
              <AppIcon v-if="busy === 'save'" name="loader-circle" />
              {{ busy === 'save' ? 'Saving…' : 'Save purchase' }}
            </button>
          </div>
        </section>
      </form>
    </div>
  </div>
</template>
