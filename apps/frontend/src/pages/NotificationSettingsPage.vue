<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import KpSwitch from '../components/KpSwitch.vue'
import PageHeader from '../components/PageHeader.vue'
import { ApiProblem } from '../lib/api'
import { formatDate, pluralize } from '../lib/format'
import { appStore } from '../stores/app'
import type { NotificationPreferences } from '../types'

type Kind = 'reminderDays' | 'warrantyReminderDays'

const saving = ref(false)
const adding = ref<Kind | null>(null)
const newDays = ref('')
const markingId = ref('')

const preferences = computed(() => appStore.state.preferences)
const presets: Record<Kind, number[]> = {
  reminderDays: [1, 2, 3, 5, 7, 10, 14],
  warrantyReminderDays: [7, 14, 30, 60, 90],
}

const timezoneName = computed(() => {
  try {
    return (
      new Intl.DateTimeFormat('en-US', {
        timeZone: appStore.state.user.timezone,
        timeZoneName: 'long',
      })
        .formatToParts(new Date())
        .find((part) => part.type === 'timeZoneName')?.value ?? appStore.state.user.timezone
    )
  } catch {
    return appStore.state.user.timezone
  }
})

// Settings apply immediately; a failed save puts the previous values back.
const apply = async (change: Partial<NotificationPreferences>): Promise<void> => {
  if (saving.value) return
  const previous: NotificationPreferences = {
    ...preferences.value,
    reminderDays: [...preferences.value.reminderDays],
    warrantyReminderDays: [...preferences.value.warrantyReminderDays],
  }
  const next: NotificationPreferences = { ...previous, ...change }
  saving.value = true
  try {
    await appStore.updatePreferences(next)
  } catch (error) {
    appStore.state.preferences = previous
    appStore.showToast(
      error instanceof ApiProblem ? error.problem.detail : 'Preferences could not be saved.',
      'danger',
    )
  } finally {
    saving.value = false
  }
}

const remove = (kind: Kind, days: number): Promise<void> =>
  apply({ [kind]: preferences.value[kind].filter((value) => value !== days) })

const available = (kind: Kind): number[] =>
  presets[kind].filter((days) => !preferences.value[kind].includes(days))

const startAdding = (kind: Kind): void => {
  adding.value = kind
  newDays.value = String(available(kind)[0] ?? '')
}

const add = async (): Promise<void> => {
  const kind = adding.value
  const days = Number.parseInt(newDays.value, 10)
  if (!kind || !Number.isInteger(days)) return
  adding.value = null
  await apply({ [kind]: [...preferences.value[kind], days].sort((left, right) => right - left) })
}

const setChannel = (channel: 'email' | 'inApp', value: boolean): Promise<void> =>
  apply({ [channel]: value })

const setQuietHours = (value: boolean): Promise<void> => apply({ quietHours: value })

const saveQuietTimes = (event: Event): Promise<void> => {
  const form = new FormData(event.target as HTMLFormElement)
  return apply({
    quietFrom: String(form.get('quietFrom')),
    quietUntil: String(form.get('quietUntil')),
  })
}

const unread = computed(() => appStore.unreadNotifications.value)

const markRead = async (notificationId: string): Promise<void> => {
  if (markingId.value) return
  markingId.value = notificationId
  try {
    await appStore.markNotificationRead(notificationId)
  } catch (error) {
    appStore.showToast(
      error instanceof ApiProblem ? error.problem.detail : 'The notification could not be updated.',
      'danger',
    )
  } finally {
    markingId.value = ''
  }
}

const sections: Array<{ kind: Kind; title: string; description: string; limit: number }> = [
  {
    kind: 'reminderDays',
    title: 'Return deadlines',
    description: 'Returns are short, so remind early and again close to the date.',
    limit: 8,
  },
  {
    kind: 'warrantyReminderDays',
    title: 'Warranty deadlines',
    description: 'Warranties are long, so one reminder a month ahead is usually enough.',
    limit: 8,
  },
]
</script>

<template>
  <div class="settings-page">
    <PageHeader
      title="Notifications"
      summary="Pick when we remind you. Up to 8 reminders for each kind of deadline."
    />

    <div class="l-workspace">
      <div class="settings-page__main" :aria-busy="saving">
        <section
          v-for="section in sections"
          :key="section.kind"
          class="c-section"
          :aria-labelledby="`${section.kind}-title`"
        >
          <div class="c-section__header">
            <div class="c-section__titles">
              <h2 :id="`${section.kind}-title`" class="c-section__title">{{ section.title }}</h2>
              <p class="c-section__description">{{ section.description }}</p>
            </div>
          </div>
          <ul class="chip-list">
            <li v-for="days in preferences[section.kind]" :key="days" class="c-chip">
              {{ pluralize(days, 'day') }} before
              <button
                class="c-chip__remove"
                type="button"
                :aria-label="`Remove the ${pluralize(days, 'day')} reminder`"
                :disabled="saving"
                @click="remove(section.kind, days)"
              >
                <AppIcon name="x" :size="16" />
              </button>
            </li>
            <li
              v-if="
                adding !== section.kind &&
                preferences[section.kind].length < section.limit &&
                available(section.kind).length
              "
            >
              <button
                class="c-button c-button--ghost c-button--sm c-button--has-icon"
                type="button"
                :disabled="saving"
                @click="startAdding(section.kind)"
              >
                <AppIcon name="plus" :size="16" /> Add reminder
              </button>
            </li>
            <li v-if="adding === section.kind">
              <form class="chip-add" @submit.prevent="add">
                <label class="sr-only" :for="`${section.kind}-new`">Days before the deadline</label>
                <select
                  :id="`${section.kind}-new`"
                  v-model="newDays"
                  class="c-select chip-add__select"
                >
                  <option v-for="days in available(section.kind)" :key="days" :value="String(days)">
                    {{ pluralize(days, 'day') }} before
                  </option>
                </select>
                <button class="c-button c-button--secondary c-button--sm" type="submit">Add</button>
                <button
                  class="c-button c-button--ghost c-button--sm"
                  type="button"
                  @click="adding = null"
                >
                  Cancel
                </button>
              </form>
            </li>
          </ul>
          <p v-if="!preferences[section.kind].length" class="t-body-md t-secondary">
            No reminders for these deadlines.
          </p>
        </section>

        <section class="c-section" aria-labelledby="where-title">
          <div class="c-section__header">
            <h2 id="where-title" class="c-section__title c-section__titles">Where</h2>
          </div>
          <div class="switch-list">
            <KpSwitch
              :model-value="preferences.email"
              :label="`Email to ${appStore.state.user.email}`"
              :disabled="saving"
              @update:model-value="setChannel('email', $event)"
            />
            <KpSwitch
              :model-value="preferences.inApp"
              label="In the app"
              :disabled="saving"
              @update:model-value="setChannel('inApp', $event)"
            />
            <KpSwitch
              :model-value="preferences.quietHours"
              label="Quiet hours"
              described-by="quiet-hours-note"
              :disabled="saving"
              @update:model-value="setQuietHours"
            />
          </div>
          <p id="quiet-hours-note" class="t-body-md t-secondary">
            Reminders that fall inside quiet hours wait until they end.
          </p>
          <form v-if="preferences.quietHours" class="quiet-hours" @submit.prevent="saveQuietTimes">
            <label class="c-field">
              <span class="c-field__label">From</span>
              <input class="c-input" type="time" name="quietFrom" :value="preferences.quietFrom" />
            </label>
            <label class="c-field">
              <span class="c-field__label">Until</span>
              <input
                class="c-input"
                type="time"
                name="quietUntil"
                :value="preferences.quietUntil"
              />
            </label>
            <button class="c-button c-button--secondary" type="submit" :disabled="saving">
              Save hours
            </button>
          </form>
        </section>

        <section class="c-section" aria-labelledby="inbox-title">
          <div class="c-section__header">
            <h2 id="inbox-title" class="c-section__title c-section__titles">In-app reminders</h2>
          </div>
          <ul v-if="unread.length" class="inbox">
            <li v-for="notification in unread" :key="notification.id" class="inbox__item">
              <AppIcon name="bell" />
              <span class="inbox__text">
                <RouterLink
                  class="t-body-md-strong text-link"
                  :to="`/app/purchases/${notification.purchaseId}`"
                >
                  {{ notification.message }}
                </RouterLink>
                <span class="t-caption-md t-secondary">
                  {{ notification.merchant
                  }}{{
                    notification.createdAt
                      ? `, ${formatDate(notification.createdAt.slice(0, 10), { day: 'numeric', month: 'long' })}`
                      : ''
                  }}
                </span>
              </span>
              <button
                class="c-button c-button--ghost c-button--sm"
                type="button"
                :disabled="markingId === notification.id"
                @click="markRead(notification.id)"
              >
                Mark as read
              </button>
            </li>
          </ul>
          <p v-else class="t-body-md t-secondary">You’re all caught up.</p>
        </section>
      </div>

      <aside class="c-note-stack">
        <div class="c-note">
          <h2>Times</h2>
          <p>
            Reminders arrive at 9:00 in your time zone, {{ timezoneName }}. Change it in your
            <RouterLink class="text-link" to="/app/profile">profile</RouterLink>.
          </p>
        </div>
        <div class="c-note">
          <h2>Delivery</h2>
          <p>
            Each reminder goes out once. If an email’s delivery can’t be confirmed, KeepProof
            doesn’t send a duplicate; the in-app reminder still appears.
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
