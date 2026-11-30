<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { PurchaseInput } from '../api/generated'
import AppIcon from '../components/AppIcon.vue'
import EmptyState from '../components/EmptyState.vue'
import KpField from '../components/KpField.vue'
import PageHeader from '../components/PageHeader.vue'
import { ApiProblem, createCorrelationId } from '../lib/api'
import { addDays, addPeriod, todayIso } from '../lib/dates'
import { remindersSentence } from '../lib/deadlines'
import { formatDate, formatDayMonthYear, formatShortWeekday, pluralize } from '../lib/format'
import { minorToDecimal, parseMoneyToMinor } from '../lib/money'
import { appStore } from '../stores/app'
import type { CountingConvention, PeriodUnit, Purchase } from '../types'
import {
  validateManualPurchase,
  type ManualPurchaseDraft,
  type ValidationErrors,
} from '../validation'

interface DraftItem {
  id: string
  name: string
  quantity: string
  unitPrice: string
  serialNumber: string
}

const route = useRoute()
const router = useRouter()
const editing = computed(() => typeof route.params.id === 'string')
const existing = computed<Purchase | undefined>(() =>
  editing.value ? appStore.purchaseById(String(route.params.id)) : undefined,
)

const createItem = (seed: Partial<DraftItem> = {}): DraftItem => ({
  id: createCorrelationId(),
  name: '',
  quantity: '1',
  unitPrice: '',
  serialNumber: '',
  ...seed,
})

// Presets cover common store terms; "Other" keeps any period the engine supports.
const returnPresets = ['14', '30', '60', '90']
const warrantyPresets = ['6', '12', '24', '36', '60']

const today = todayIso(appStore.state.user.timezone)
const source = existing.value

const presetFor = (
  quantity: number | undefined,
  unit: PeriodUnit | undefined,
  presets: string[],
  presetUnit: PeriodUnit,
): string => {
  if (!quantity || !unit) return 'none'
  return unit === presetUnit && presets.includes(String(quantity)) ? String(quantity) : 'other'
}

const form = reactive({
  merchant: source?.merchant ?? '',
  purchaseDate: source?.purchaseDate ?? today,
  receiptNumber: source?.orderNumber ?? '',
  currency: source?.currency ?? 'USD',
  total: source ? minorToDecimal(source.totalMinor, source.currency) : '',
  countryRegion: source?.countryCode ?? 'US',
  returnChoice: presetFor(
    source?.returnTerms?.quantity ?? (source ? undefined : 30),
    source?.returnTerms?.unit ?? (source ? undefined : 'days'),
    returnPresets,
    'days',
  ),
  returnPeriod: String(source?.returnTerms?.quantity ?? 30),
  returnUnit: (source?.returnTerms?.unit ?? 'days') as PeriodUnit,
  warrantyChoice: presetFor(
    source?.warrantyTerms?.quantity ?? (source ? undefined : 12),
    source?.warrantyTerms?.unit ?? (source ? undefined : 'months'),
    warrantyPresets,
    'months',
  ),
  warrantyPeriod: String(source?.warrantyTerms?.quantity ?? 12),
  warrantyUnit: (source?.warrantyTerms?.unit ?? 'months') as PeriodUnit,
  convention: (source?.returnTerms?.countingConvention ??
    'purchase_day_exclusive') as CountingConvention,
  manualReturnDeadline:
    source?.returnDeadline?.source === 'manual_override' ? source.returnDeadline.dueOn : '',
  manualReturnReason: source?.manualReturnReason ?? '',
  manualWarrantyDeadline:
    source?.warrantyDeadline?.source === 'manual_override' ? source.warrantyDeadline.dueOn : '',
  manualWarrantyReason: source?.manualWarrantyReason ?? '',
  notes: source?.notes ?? '',
  items: source?.items.length
    ? source.items.map((item) =>
        createItem({
          name: item.name,
          quantity: String(item.quantity),
          unitPrice: item.unitPriceMinor
            ? minorToDecimal(item.unitPriceMinor, source.currency)
            : '',
          serialNumber: item.serialNumber ?? '',
        }),
      )
    : [createItem()],
})

const errors = ref<ValidationErrors>({})
const apiErrors = ref<Record<string, string[]>>({})
const requestError = ref('')
const busy = ref<'save' | 'draft' | null>(null)
// Drafts stay drafts until saved for real; an active purchase can't go back to draft.
const canDraft = computed(() => !editing.value || existing.value?.status === 'draft')
const moreOpen = ref(
  Boolean(source?.notes || form.manualReturnDeadline || form.manualWarrantyDeadline),
)

const returnQuantity = computed(() =>
  form.returnChoice === 'none'
    ? ''
    : form.returnChoice === 'other'
      ? form.returnPeriod
      : form.returnChoice,
)
const returnUnit = computed<PeriodUnit>(() =>
  form.returnChoice === 'other' ? form.returnUnit : 'days',
)
const warrantyQuantity = computed(() =>
  form.warrantyChoice === 'none'
    ? ''
    : form.warrantyChoice === 'other'
      ? form.warrantyPeriod
      : form.warrantyChoice,
)
const warrantyUnit = computed<PeriodUnit>(() =>
  form.warrantyChoice === 'other' ? form.warrantyUnit : 'months',
)

// "In US dollars." reads better than the display name "US Dollar".
const currencyName = computed(() => {
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: form.currency.toUpperCase(),
      currencyDisplay: 'name',
    }).formatToParts(2)
    return parts.find((part) => part.type === 'currency')?.value ?? form.currency
  } catch {
    return form.currency
  }
})

const fieldError = (key: string, apiKey = key): string | undefined =>
  errors.value[key] ?? apiErrors.value[apiKey]?.[0]

// Preview mirrors the engine's counting; the saved result comes from the server.
const dueDate = (quantity: string, unit: PeriodUnit): string | undefined => {
  const amount = Number.parseInt(quantity, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.purchaseDate) || !Number.isInteger(amount) || amount <= 0)
    return undefined
  const due = addPeriod(form.purchaseDate, amount, unit)
  return form.convention === 'purchase_day_inclusive' ? addDays(due, -1) : due
}

const preview = computed(() => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(form.purchaseDate)
    ? formatDate(form.purchaseDate, { day: 'numeric', month: 'long' })
    : ''
  const returnBy = form.manualReturnDeadline || dueDate(returnQuantity.value, returnUnit.value)
  const warrantyUntil =
    form.manualWarrantyDeadline || dueDate(warrantyQuantity.value, warrantyUnit.value)
  const unitLabel = (quantity: string, unit: PeriodUnit) =>
    pluralize(Number(quantity), unit.replace(/s$/, ''))
  return {
    returnBy,
    returnRule: returnBy
      ? `${form.manualReturnDeadline ? 'Set by hand.' : `${unitLabel(returnQuantity.value, returnUnit.value)} after ${date}.`} ${remindersSentence(appStore.state.preferences.reminderDays, '')}.`
      : 'No return window.',
    warrantyUntil,
    warrantyRule: warrantyUntil
      ? `${form.manualWarrantyDeadline ? 'Set by hand.' : `${unitLabel(warrantyQuantity.value, warrantyUnit.value)} from ${date}.`} ${remindersSentence(appStore.state.preferences.warrantyReminderDays, '')}.`
      : 'No warranty.',
  }
})

const validationDraft = (): ManualPurchaseDraft => ({
  merchant: form.merchant,
  purchaseDate: form.purchaseDate,
  receiptNumber: form.receiptNumber,
  currency: form.currency,
  total: form.total,
  countryRegion: form.countryRegion,
  returnPeriod: returnQuantity.value,
  warrantyPeriod: warrantyQuantity.value,
  manualReturnDeadline: form.manualReturnDeadline,
  manualReturnReason: form.manualReturnReason,
  manualWarrantyDeadline: form.manualWarrantyDeadline,
  manualWarrantyReason: form.manualWarrantyReason,
  items: form.items,
})

const focusFirstError = (): void => {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('.manual-page [aria-invalid="true"]')?.focus()
  })
}

const submit = async (asDraft = false): Promise<void> => {
  if (busy.value) return
  form.currency = form.currency.trim().toUpperCase()
  errors.value = validateManualPurchase(validationDraft())
  apiErrors.value = {}
  requestError.value = ''
  if (
    errors.value.manualReturnDeadline ||
    errors.value.manualWarrantyDeadline ||
    errors.value.currency
  ) {
    moreOpen.value = true
  }
  if (Object.keys(errors.value).length) {
    focusFirstError()
    return
  }

  const totalMinor = parseMoneyToMinor(form.total, form.currency)
  if (totalMinor === undefined) return

  const input: PurchaseInput = {
    merchant: form.merchant.trim(),
    purchase_date: form.purchaseDate,
    timezone: appStore.state.user.timezone,
    receipt_number: form.receiptNumber.trim() || null,
    currency: form.currency,
    total_minor: totalMinor,
    country_region: form.countryRegion.trim().toUpperCase(),
    return_period_quantity: returnQuantity.value ? Number.parseInt(returnQuantity.value, 10) : null,
    return_period_unit: returnQuantity.value ? returnUnit.value : null,
    return_counting_convention: form.convention,
    warranty_period_quantity: warrantyQuantity.value
      ? Number.parseInt(warrantyQuantity.value, 10)
      : null,
    warranty_period_unit: warrantyQuantity.value ? warrantyUnit.value : null,
    warranty_counting_convention: form.convention,
    manual_return_deadline: form.manualReturnDeadline || null,
    manual_return_reason: form.manualReturnReason.trim() || null,
    manual_warranty_deadline: form.manualWarrantyDeadline || null,
    manual_warranty_reason: form.manualWarrantyReason.trim() || null,
    notes: form.notes.trim() || null,
    save_as_draft: asDraft,
    items: form.items.map((item) => ({
      name: item.name.trim(),
      quantity: Number.parseInt(item.quantity, 10),
      unit_price_minor: item.unitPrice
        ? (parseMoneyToMinor(item.unitPrice, form.currency) ?? null)
        : null,
      serial_number: item.serialNumber.trim() || null,
    })),
  }

  busy.value = asDraft ? 'draft' : 'save'
  try {
    const purchaseId =
      editing.value && existing.value
        ? await appStore.replacePurchase(existing.value.id, input)
        : await appStore.createManualPurchase(input)
    await router.push(asDraft ? '/app/purchases' : `/app/purchases/${purchaseId}`)
  } catch (error) {
    if (error instanceof ApiProblem) {
      apiErrors.value = error.problem.errors ?? {}
      requestError.value = error.problem.detail
      focusFirstError()
    } else {
      requestError.value = 'The purchase could not be saved. Please try again.'
    }
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div v-if="editing && !existing" class="manual-page">
    <PageHeader title="Purchase not found" :back="{ to: '/app/purchases', label: 'Purchases' }" />
    <EmptyState
      title="This purchase isn’t here"
      description="It may have been deleted, or it belongs to another household."
    />
  </div>

  <div v-else class="manual-page">
    <PageHeader
      :title="editing ? 'Edit purchase' : 'Enter a purchase'"
      :summary="
        editing
          ? 'Change anything you need. KeepProof recalculates both deadlines when you save.'
          : 'No receipt to upload? Store, date and total are enough to start tracking.'
      "
      :back="
        editing && existing
          ? { to: `/app/purchases/${existing.id}`, label: 'Purchase' }
          : { to: '/app/purchases/new', label: 'Add purchase' }
      "
    />

    <form class="l-workspace manual-page__workspace" novalidate @submit.prevent="submit()">
      <div class="manual-page__form">
        <section class="c-section" aria-labelledby="manual-purchase">
          <div class="c-section__header">
            <h2 id="manual-purchase" class="c-section__title">Purchase</h2>
          </div>
          <div class="form-grid">
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Store"
              :error="fieldError('merchant')"
            >
              <input
                :id="id"
                v-model="form.merchant"
                class="c-input"
                autocomplete="organization"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Purchase date"
              :error="fieldError('purchaseDate', 'purchase_date')"
            >
              <input
                :id="id"
                v-model="form.purchaseDate"
                class="c-input"
                type="date"
                :max="today"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Total paid"
              :hint="`In ${currencyName}. Change the currency under More details.`"
              :error="fieldError('total', 'total_minor')"
            >
              <input
                :id="id"
                v-model="form.total"
                class="c-input"
                inputmode="decimal"
                placeholder="0.00"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Receipt number"
              :error="fieldError('receiptNumber', 'receipt_number')"
            >
              <input
                :id="id"
                v-model="form.receiptNumber"
                class="c-input"
                placeholder="Optional"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
          </div>
        </section>

        <section class="c-section" aria-labelledby="manual-items">
          <div class="c-section__header">
            <div class="c-section__titles">
              <h2 id="manual-items" class="c-section__title">Items</h2>
              <p class="c-section__description">
                Name each item you may return or claim. The first one names the purchase.
              </p>
            </div>
          </div>
          <div v-for="(item, index) in form.items" :key="item.id" class="manual-item">
            <div class="form-grid">
              <KpField
                v-slot="{ id, describedBy, invalid }"
                :label="form.items.length > 1 ? `Item ${index + 1}` : 'Item'"
                :error="fieldError(`items.${index}.name`)"
              >
                <input
                  :id="id"
                  v-model="item.name"
                  class="c-input"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
              <KpField v-slot="{ id, describedBy, invalid }" label="Serial number">
                <input
                  :id="id"
                  v-model="item.serialNumber"
                  class="c-input"
                  placeholder="Optional"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
            </div>
            <button
              v-if="form.items.length > 1"
              class="c-button c-button--ghost c-button--sm c-button--has-icon manual-item__remove"
              type="button"
              @click="form.items.splice(index, 1)"
            >
              <AppIcon name="x" :size="16" /> Remove item {{ index + 1 }}
            </button>
          </div>
          <div>
            <button
              class="c-button c-button--ghost c-button--sm c-button--has-icon"
              type="button"
              @click="form.items.push(createItem())"
            >
              <AppIcon name="plus" :size="16" /> Add another item
            </button>
          </div>
        </section>

        <section class="c-section" aria-labelledby="manual-deadlines">
          <div class="c-section__header">
            <div class="c-section__titles">
              <h2 id="manual-deadlines" class="c-section__title">Deadlines</h2>
              <p class="c-section__description">
                Use the store’s terms. Most stores count from the day after purchase.
              </p>
            </div>
          </div>
          <div class="form-grid">
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Return window"
              :error="fieldError('returnPeriod', 'return_period_quantity')"
            >
              <select
                :id="id"
                v-model="form.returnChoice"
                class="c-select"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              >
                <option value="none">No return window</option>
                <option v-for="days in returnPresets" :key="days" :value="days">
                  {{ days }} days
                </option>
                <option value="other">Other…</option>
              </select>
              <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" />
            </KpField>
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Warranty"
              :error="fieldError('warrantyPeriod', 'warranty_period_quantity')"
            >
              <select
                :id="id"
                v-model="form.warrantyChoice"
                class="c-select"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              >
                <option value="none">No warranty</option>
                <option v-for="months in warrantyPresets" :key="months" :value="months">
                  {{ months }} months
                </option>
                <option value="other">Other…</option>
              </select>
              <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" />
            </KpField>
            <div v-if="form.returnChoice === 'other'" class="manual-period">
              <KpField v-slot="{ id }" label="Return period">
                <input :id="id" v-model="form.returnPeriod" class="c-input" inputmode="numeric" />
              </KpField>
              <KpField v-slot="{ id }" label="Unit">
                <select :id="id" v-model="form.returnUnit" class="c-select">
                  <option value="days">days</option>
                  <option value="months">months</option>
                  <option value="years">years</option>
                </select>
                <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" />
              </KpField>
            </div>
            <div v-if="form.warrantyChoice === 'other'" class="manual-period">
              <KpField v-slot="{ id }" label="Warranty period">
                <input :id="id" v-model="form.warrantyPeriod" class="c-input" inputmode="numeric" />
              </KpField>
              <KpField v-slot="{ id }" label="Unit">
                <select :id="id" v-model="form.warrantyUnit" class="c-select">
                  <option value="days">days</option>
                  <option value="months">months</option>
                  <option value="years">years</option>
                </select>
                <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" />
              </KpField>
            </div>
            <KpField v-slot="{ id, describedBy }" label="Counting starts">
              <select
                :id="id"
                v-model="form.convention"
                class="c-select"
                :aria-describedby="describedBy"
              >
                <option value="purchase_day_exclusive">Day after purchase</option>
                <option value="purchase_day_inclusive">Day of purchase</option>
              </select>
              <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" />
            </KpField>
          </div>
        </section>

        <details
          class="manual-more"
          :open="moreOpen"
          @toggle="moreOpen = ($event.target as HTMLDetailsElement).open"
        >
          <summary class="c-button c-button--ghost c-button--has-icon">
            <AppIcon :name="moreOpen ? 'chevron-up' : 'chevron-down'" /> More details
          </summary>
          <div class="manual-more__body">
            <div class="form-grid">
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Currency"
                hint="Three-letter code, like USD or EUR."
                :error="fieldError('currency')"
              >
                <input
                  :id="id"
                  v-model="form.currency"
                  class="c-input"
                  maxlength="3"
                  autocapitalize="characters"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Bought in"
                hint="Country or region code, like US."
                :error="fieldError('countryRegion', 'country_region')"
              >
                <input
                  :id="id"
                  v-model="form.countryRegion"
                  class="c-input"
                  maxlength="80"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
            </div>
            <div v-for="(item, index) in form.items" :key="`price-${item.id}`" class="form-grid">
              <KpField
                v-slot="{ id, describedBy, invalid }"
                :label="`Price of ${item.name || `item ${index + 1}`}`"
                :error="fieldError(`items.${index}.unitPrice`)"
              >
                <input
                  :id="id"
                  v-model="item.unitPrice"
                  class="c-input"
                  inputmode="decimal"
                  placeholder="Optional"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Quantity"
                :error="fieldError(`items.${index}.quantity`)"
              >
                <input
                  :id="id"
                  v-model="item.quantity"
                  class="c-input"
                  inputmode="numeric"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
            </div>
            <div class="form-grid">
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Return date set by hand"
                hint="Only if the store gave you a different date."
                :error="fieldError('manualReturnDeadline', 'manual_return_deadline')"
              >
                <input
                  :id="id"
                  v-model="form.manualReturnDeadline"
                  class="c-input"
                  type="date"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Why"
                :error="fieldError('manualReturnReason', 'manual_return_reason')"
              >
                <input
                  :id="id"
                  v-model="form.manualReturnReason"
                  class="c-input"
                  maxlength="240"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Warranty end set by hand"
                :error="fieldError('manualWarrantyDeadline', 'manual_warranty_deadline')"
              >
                <input
                  :id="id"
                  v-model="form.manualWarrantyDeadline"
                  class="c-input"
                  type="date"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
              <KpField
                v-slot="{ id, describedBy, invalid }"
                label="Why"
                :error="fieldError('manualWarrantyReason', 'manual_warranty_reason')"
              >
                <input
                  :id="id"
                  v-model="form.manualWarrantyReason"
                  class="c-input"
                  maxlength="240"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </KpField>
            </div>
            <KpField
              v-slot="{ id, describedBy }"
              label="Notes"
              hint="Where the box is, what the store said, anything useful later."
            >
              <textarea
                :id="id"
                v-model="form.notes"
                class="c-textarea"
                maxlength="10000"
                :aria-describedby="describedBy"
              ></textarea>
            </KpField>
          </div>
        </details>
      </div>

      <aside class="manual-page__side">
        <section class="track-card manual-page__track" aria-labelledby="manual-track">
          <h2 id="manual-track" class="t-heading-md">KeepProof will track</h2>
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
                {{ preview.warrantyUntil ? formatDayMonthYear(preview.warrantyUntil) : '—' }}
              </p>
              <p class="t-body-sm t-secondary">{{ preview.warrantyRule }}</p>
            </div>
          </div>
          <p v-if="requestError" class="c-field__helper c-field__helper--error" role="alert">
            <AppIcon name="circle-alert" :size="16" /> {{ requestError }}
          </p>
          <div class="track-card__footer">
            <p class="t-body-sm t-secondary">You can change any of this later.</p>
            <RouterLink
              v-if="editing && existing"
              class="c-button c-button--ghost"
              :to="`/app/purchases/${existing.id}`"
            >
              Cancel
            </RouterLink>
            <button
              v-if="canDraft"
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
              {{
                busy === 'save'
                  ? 'Saving…'
                  : editing && existing?.status !== 'draft'
                    ? 'Save changes'
                    : 'Save purchase'
              }}
            </button>
          </div>
        </section>
      </aside>
    </form>
  </div>
</template>
