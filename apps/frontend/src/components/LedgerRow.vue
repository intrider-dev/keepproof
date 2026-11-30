<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { kindLabel, purchaseTitle, shortRule, type DeadlineEntry } from '../lib/deadlines'
import { deadlineDistance, formatDayMonth, formatLedgerDate } from '../lib/format'

const props = defineProps<{ entry: DeadlineEntry; today: string }>()

const urgency = computed(() => {
  const days = props.entry.deadline.daysLeft
  if (days < 0) return 'past'
  return days <= 7 ? 'soon' : 'later'
})

const title = computed(() => purchaseTitle(props.entry.purchase))
</script>

<!-- One link per row, like a line on the receipt; "soon" circles the date in yellow. -->
<template>
  <li class="c-ledger-row" :class="`c-ledger-row--${urgency}`">
    <RouterLink class="c-ledger-row__link" :to="`/app/purchases/${entry.purchase.id}`">
      <span class="c-ledger-row__date">
        <time class="c-ledger-row__mark" :datetime="entry.deadline.dueOn">
          <span class="c-ledger-row__date-wide">{{
            formatLedgerDate(entry.deadline.dueOn, today, true)
          }}</span>
          <span class="c-ledger-row__date-compact">{{ formatDayMonth(entry.deadline.dueOn) }}</span>
        </time>
      </span>
      <span class="c-ledger-row__item">
        <span class="c-ledger-row__name">{{ title }}</span>
        <span class="c-ledger-row__store">
          {{ entry.purchase.merchant
          }}<span class="c-ledger-row__store-kind"
            >, {{ urgency === 'past' ? 'closed' : entry.kind }}</span
          >
        </span>
      </span>
      <span class="c-ledger-row__rule">{{ shortRule(entry.purchase, entry.kind, today) }}</span>
      <span class="c-ledger-row__kind">{{ kindLabel(entry.kind) }}</span>
      <span class="c-ledger-row__due">{{ deadlineDistance(entry.deadline.daysLeft) }}</span>
    </RouterLink>
  </li>
</template>
