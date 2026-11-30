<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from './AppIcon.vue'
import {
  provenanceSentence,
  purchaseTitle,
  ruleSentence,
  ticketTitle,
  type DeadlineEntry,
} from '../lib/deadlines'
import { formatLongDate, formatMoney, formatShortWeekday, pluralize } from '../lib/format'
import { minorToDecimal } from '../lib/money'

const props = defineProps<{ entry: DeadlineEntry }>()
const emit = defineEmits<{ calendar: []; claim: []; original: [] }>()

const purchase = computed(() => props.entry.purchase)
const deadline = computed(() => props.entry.deadline)
const isReturn = computed(() => props.entry.kind === 'return')

const countdownLabel = computed(() => {
  const days = deadline.value.daysLeft
  if (days === 0) return isReturn.value ? 'last day to return' : 'last day of warranty'
  const unit = pluralize(days, 'day').replace(/^[\d,]+ /, '')
  return isReturn.value ? `${unit} to return` : `${unit} of warranty left`
})

const periodLabel = (kind: 'return' | 'warranty'): string | undefined => {
  const terms = kind === 'return' ? purchase.value.returnTerms : purchase.value.warrantyTerms
  if (!terms) return undefined
  return pluralize(terms.quantity, terms.unit.replace(/s$/, ''))
}

const firstItem = computed(() => purchase.value.items[0])
const canOpenOriginal = computed(() => Boolean(purchase.value.document?.retainOriginal))
</script>

<template>
  <div class="c-deadline-ticket">
    <article class="c-deadline-ticket__ticket" :aria-labelledby="`ticket-${deadline.id}`">
      <div class="c-deadline-ticket__stub">
        <p class="c-deadline-ticket__countdown">
          <span class="t-numeric-hero">{{ Math.max(deadline.daysLeft, 0) }}</span>
          <span class="t-heading-md">{{ countdownLabel }}</span>
        </p>
        <p class="c-deadline-ticket__due">
          <span class="t-body-sm">{{ isReturn ? 'Window closes' : 'Warranty ends' }}</span
          >{{ ' ' }}<span class="t-body-lg-strong">{{ formatLongDate(deadline.dueOn) }}</span>
        </p>
      </div>

      <div class="c-deadline-ticket__body">
        <h2 :id="`ticket-${deadline.id}`" class="c-deadline-ticket__title t-display-md">
          {{ ticketTitle(entry) }}
        </h2>
        <dl class="c-deadline-ticket__facts">
          <div>
            <dt class="t-body-sm t-secondary">Store</dt>
            <dd class="t-body-lg-strong">{{ purchase.merchant }}</dd>
          </div>
          <div>
            <dt class="t-body-sm t-secondary">Paid</dt>
            <dd class="t-numeric-lg">{{ formatMoney(purchase.totalMinor, purchase.currency) }}</dd>
          </div>
          <div class="c-deadline-ticket__bought">
            <dt class="t-body-sm t-secondary">Bought</dt>
            <dd class="t-body-lg-strong">{{ formatShortWeekday(purchase.purchaseDate) }}</dd>
          </div>
        </dl>
        <p class="c-deadline-ticket__rule">
          <AppIcon name="history" />
          <span>{{ ruleSentence(purchase, entry.kind) }} {{ provenanceSentence(purchase) }}</span>
        </p>
        <div class="c-deadline-ticket__actions">
          <RouterLink class="c-button c-button--secondary" :to="`/app/purchases/${purchase.id}`">
            View purchase
            <span class="sr-only">: {{ purchaseTitle(purchase) }}</span>
          </RouterLink>
          <button
            class="c-button c-button--ghost c-button--has-icon c-deadline-ticket__wide-action"
            type="button"
            @click="emit('calendar')"
          >
            <AppIcon name="calendar" /> Add to calendar
          </button>
          <button
            class="c-icon-button c-icon-button--secondary c-deadline-ticket__compact-action"
            type="button"
            aria-label="Add to calendar"
            @click="emit('calendar')"
          >
            <AppIcon name="calendar" />
          </button>
          <button
            class="c-button c-button--ghost c-button--has-icon c-deadline-ticket__wide-action"
            type="button"
            @click="emit('claim')"
          >
            <AppIcon name="download" /> Claim package
          </button>
        </div>
      </div>

      <aside class="c-deadline-ticket__receipt" aria-label="From the receipt">
        <div class="c-receipt-lines">
          <p class="c-receipt-lines__line">
            <span>{{ purchase.merchant }}</span>
          </p>
          <p v-if="purchase.orderNumber" class="c-receipt-lines__line">
            <span>Receipt</span><span>{{ purchase.orderNumber }}</span>
          </p>
          <p class="c-receipt-lines__line">
            <span>Date</span
            ><time :datetime="purchase.purchaseDate">{{ purchase.purchaseDate }}</time>
          </p>
          <p v-if="firstItem" class="c-receipt-lines__line">
            <span class="c-receipt-lines__item">{{ firstItem.name }}</span>
            <span>{{
              minorToDecimal(firstItem.unitPriceMinor * firstItem.quantity, purchase.currency)
            }}</span>
          </p>
          <p class="c-receipt-lines__line">
            <span>Total, {{ purchase.currency }}</span>
            <span>{{ minorToDecimal(purchase.totalMinor, purchase.currency) }}</span>
          </p>
          <p
            v-if="periodLabel('return')"
            class="c-receipt-lines__line"
            :class="{ 'c-receipt-lines__line--source': isReturn }"
          >
            <span>Return window</span><span>{{ periodLabel('return') }}</span>
          </p>
          <p
            v-if="periodLabel('warranty')"
            class="c-receipt-lines__line"
            :class="{ 'c-receipt-lines__line--source': !isReturn }"
          >
            <span>Limited warranty</span><span>{{ periodLabel('warranty') }}</span>
          </p>
        </div>
        <div class="c-deadline-ticket__receipt-footer">
          <AppIcon name="lock" :size="16" />
          <span class="t-caption-md t-secondary">
            {{ canOpenOriginal ? 'Original kept private' : 'No original stored' }}
          </span>
          <button
            v-if="canOpenOriginal"
            class="c-button c-button--secondary c-button--sm c-button--has-icon"
            type="button"
            @click="emit('original')"
          >
            <AppIcon name="eye" :size="16" /> Open
          </button>
        </div>
      </aside>
    </article>
  </div>
</template>
