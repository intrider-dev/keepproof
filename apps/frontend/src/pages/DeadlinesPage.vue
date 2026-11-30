<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import DeadlineScale from '../components/DeadlineScale.vue'
import EmptyState from '../components/EmptyState.vue'
import LedgerRow from '../components/LedgerRow.vue'
import PageHeader from '../components/PageHeader.vue'
import { todayIso } from '../lib/dates'
import {
  closedEntries,
  deadlineEntries,
  openEntries,
  purchaseTitle,
  remindersSentence,
  type DeadlineEntry,
} from '../lib/deadlines'
import { downloadTextFile } from '../lib/download'
import { formatDate, pluralize } from '../lib/format'
import { firstName } from '../lib/people'
import { appStore } from '../stores/app'

type View = 'all' | 'return' | 'warranty' | 'closed'

const view = ref<View>('all')
const views: Array<{ id: View; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'return', label: 'Returns' },
  { id: 'warranty', label: 'Warranties' },
  { id: 'closed', label: 'Closed' },
]

const today = computed(() => todayIso(appStore.state.user.timezone))
const entries = computed(() => deadlineEntries(appStore.state.purchases))
const upcoming = computed(() => openEntries(entries.value))

const visible = computed(() => {
  if (view.value === 'closed') return closedEntries(entries.value)
  if (view.value === 'all') return upcoming.value
  return upcoming.value.filter((entry) => entry.kind === view.value)
})

const months = computed(() => {
  const groups = new Map<string, DeadlineEntry[]>()
  for (const entry of visible.value) {
    const key = entry.deadline.dueOn.slice(0, 7)
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  return [...groups.entries()].map(([key, items]) => ({
    key,
    label: formatDate(`${key}-01`, { month: 'long', year: 'numeric' }),
    items,
  }))
})

const summary = computed(() => {
  const soon = upcoming.value.filter((entry) => entry.deadline.daysLeft <= 90)
  const returns = soon.filter((entry) => entry.kind === 'return').length
  const warranties = soon.length - returns
  if (!soon.length) return 'Nothing ends in the next 90 days.'
  return `${pluralize(returns, 'return')} and ${pluralize(warranties, 'warranty', 'warranties')} end in the next 90 days.`
})

const channels = computed(() => {
  const list = []
  if (appStore.state.preferences.email) list.push('by email')
  if (appStore.state.preferences.inApp) list.push('in the app')
  return list.join(' and ')
})

// Reminder settings are personal: every member gets reminders on their own schedule.
const recipients = computed(() => {
  const others = appStore.state.members
    .filter((member) => member.email !== appStore.state.user.email)
    .map((member) => firstName(member.name))
  if (!others.length) return 'These are your settings.'
  return `These are your settings. ${others.join(', ')} ${others.length === 1 ? 'gets' : 'get'} reminders on their own.`
})

// Calendar export is generated in the browser from the deadlines already on screen.
const escapeIcs = (value: string): string => value.replace(/[\\;,]/g, (match) => `\\${match}`)
const exportCalendar = (): void => {
  const events = upcoming.value.map((entry) => {
    const date = entry.deadline.dueOn.replaceAll('-', '')
    const title = `${entry.kind === 'return' ? 'Last day to return' : 'Warranty ends'}: ${purchaseTitle(entry.purchase)}`
    return [
      'BEGIN:VEVENT',
      `UID:${entry.deadline.id}@keepproof`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${date}`,
      `SUMMARY:${escapeIcs(title)}`,
      `DESCRIPTION:${escapeIcs(`${entry.purchase.merchant}. ${entry.deadline.rule}`)}`,
      'END:VEVENT',
    ].join('\r\n')
  })
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KeepProof//Deadlines//EN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n')
  downloadTextFile('keepproof-deadlines.ics', calendar, 'text/calendar;charset=utf-8')
  appStore.showToast(`${pluralize(events.length, 'deadline')} exported to a calendar file.`)
}
</script>

<template>
  <div class="deadlines-page">
    <PageHeader title="Deadlines" :summary="summary">
      <template #actions>
        <button
          class="c-button c-button--secondary c-button--has-icon"
          type="button"
          :disabled="!upcoming.length"
          @click="exportCalendar"
        >
          <AppIcon name="calendar" /> Export to calendar
        </button>
      </template>
    </PageHeader>

    <div class="c-segment deadlines-page__filter" role="radiogroup" aria-label="Show">
      <button
        v-for="option in views"
        :key="option.id"
        class="c-segment__item"
        type="button"
        role="radio"
        :aria-checked="view === option.id"
        @click="view = option.id"
      >
        {{ option.label }}
      </button>
    </div>

    <div class="l-workspace deadlines-page__workspace">
      <div class="deadlines-page__list">
        <EmptyState
          v-if="!months.length"
          :title="view === 'closed' ? 'Nothing has closed yet' : 'No open deadlines here'"
          description="Deadlines appear once a purchase has a return window or a warranty period."
        >
          <RouterLink class="c-button c-button--secondary" to="/app/purchases/new"
            >Add purchase</RouterLink
          >
        </EmptyState>
        <section
          v-for="month in months"
          :key="month.key"
          class="deadlines-month"
          :aria-labelledby="`month-${month.key}`"
        >
          <div class="deadlines-month__header">
            <h2 :id="`month-${month.key}`" class="t-heading-lg">{{ month.label }}</h2>
            <p class="t-body-sm t-secondary">{{ pluralize(month.items.length, 'deadline') }}</p>
          </div>
          <ol class="c-ledger">
            <LedgerRow
              v-for="entry in month.items"
              :key="entry.deadline.id"
              :entry="entry"
              :today="today"
            />
          </ol>
        </section>
      </div>

      <aside class="deadlines-page__side">
        <DeadlineScale :entries="upcoming" :today="today" />
        <section class="c-section" aria-labelledby="reminders-title">
          <div class="c-section__header">
            <h2
              id="reminders-title"
              class="c-section__title c-section__title--sm c-section__titles"
            >
              Reminders
            </h2>
            <RouterLink class="c-button c-button--ghost c-button--sm" to="/app/notifications"
              >Change</RouterLink
            >
          </div>
          <p class="t-body-md">
            Returns:
            {{
              remindersSentence(appStore.state.preferences.reminderDays, channels).replace(
                /^Reminders? /,
                '',
              )
            }}.
          </p>
          <p class="t-body-md">
            Warranties:
            {{
              remindersSentence(appStore.state.preferences.warrantyReminderDays, channels).replace(
                /^Reminders? /,
                '',
              )
            }}.
          </p>
          <p class="t-body-md">{{ recipients }}</p>
        </section>
      </aside>
    </div>
  </div>
</template>
