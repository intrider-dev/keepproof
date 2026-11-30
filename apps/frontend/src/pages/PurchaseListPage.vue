<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import EmptyState from '../components/EmptyState.vue'
import KpBadge from '../components/KpBadge.vue'
import PageHeader from '../components/PageHeader.vue'
import { addDays, todayIso } from '../lib/dates'
import { purchaseTitle } from '../lib/deadlines'
import { formatDate, formatLedgerDate, formatMoney, pluralize } from '../lib/format'
import { appStore } from '../stores/app'
import type { Purchase } from '../types'

const route = useRoute()
const router = useRouter()
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const status = ref<'all' | 'active' | 'review'>('all')
const store = ref('all')
const bought = ref<'all' | 'year' | 'twelve'>('all')

watch(
  () => route.query.q,
  (value) => {
    if (typeof value === 'string') search.value = value
  },
)

const today = computed(() => todayIso(appStore.state.user.timezone))

const stores = computed(() =>
  [...new Set(appStore.state.purchases.map((purchase) => purchase.merchant))].sort((left, right) =>
    left.localeCompare(right),
  ),
)

/** Nearest open deadline first; purchases waiting for review float to the top. */
const sortKey = (purchase: Purchase): string => {
  if (purchase.status !== 'active') return '0000'
  const open = [purchase.returnDeadline, purchase.warrantyDeadline]
    .filter((deadline) => deadline && deadline.daysLeft >= 0)
    .map((deadline) => deadline?.dueOn ?? '9999')
    .sort()
  return open[0] ?? '9999'
}

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  const year = today.value.slice(0, 4)
  const twelveMonthsAgo = addDays(today.value, -365)
  return appStore.state.purchases
    .filter((purchase) => {
      const matchesSearch =
        !query ||
        purchase.merchant.toLowerCase().includes(query) ||
        purchase.orderNumber.toLowerCase().includes(query) ||
        purchase.items.some((item) => item.name.toLowerCase().includes(query))
      const matchesStatus =
        status.value === 'all' ||
        (status.value === 'review' && purchase.status !== 'active') ||
        (status.value === 'active' && purchase.status === 'active')
      const matchesStore = store.value === 'all' || purchase.merchant === store.value
      const matchesBought =
        bought.value === 'all' ||
        (bought.value === 'year' && purchase.purchaseDate.startsWith(year)) ||
        (bought.value === 'twelve' && purchase.purchaseDate >= twelveMonthsAgo)
      return matchesSearch && matchesStatus && matchesStore && matchesBought
    })
    .sort((left, right) => sortKey(left).localeCompare(sortKey(right)))
})

const openReturns = computed(
  () =>
    appStore.state.purchases.filter(
      (purchase) => purchase.status === 'active' && (purchase.returnDeadline?.daysLeft ?? -1) >= 0,
    ).length,
)

const summary = computed(() => {
  const total = appStore.state.purchases.length
  const returns = openReturns.value
  return `${pluralize(total, 'purchase')}. ${returns ? `${returns} still ${returns === 1 ? 'has' : 'have'} an open return window.` : 'No return windows are open.'}`
})

const hasFilters = computed(
  () =>
    Boolean(search.value.trim()) ||
    status.value !== 'all' ||
    store.value !== 'all' ||
    bought.value !== 'all',
)

const clearFilters = async (): Promise<void> => {
  search.value = ''
  status.value = 'all'
  store.value = 'all'
  bought.value = 'all'
  if (route.query.q) await router.replace({ query: {} })
}

const reviewDocumentId = (purchase: Purchase): string | undefined =>
  appStore.state.documents.find((document) => document.purchaseId === purchase.id)?.id

interface StatusView {
  tone?: 'attention' | 'critical'
  label: string
}

const statusFor = (purchase: Purchase): StatusView => {
  if (purchase.status === 'draft') return { label: 'Draft' }
  if (purchase.status === 'needs_review') {
    const state = purchase.document?.state
    if (state === 'failed' || state === 'quarantined')
      return { tone: 'critical', label: 'Couldn’t read' }
    if (state && state !== 'needs_review') return { label: 'Reading receipt' }
    return { tone: 'attention', label: 'Check details' }
  }
  const returnLeft = purchase.returnDeadline?.daysLeft
  if (returnLeft !== undefined && returnLeft >= 0) {
    const label = `${pluralize(returnLeft, 'day')} to return`
    return returnLeft <= 7 ? { tone: 'attention', label } : { label }
  }
  if (!purchase.warrantyDeadline && !purchase.warrantyTerms)
    return { tone: 'critical', label: 'Add warranty' }
  if (purchase.warrantyDeadline && purchase.warrantyDeadline.daysLeft >= 0)
    return { label: 'Warranty only' }
  return { label: 'All closed' }
}

const rowLink = (purchase: Purchase): string => {
  const reviewId = purchase.status !== 'active' ? reviewDocumentId(purchase) : undefined
  return reviewId ? `/app/review/${reviewId}` : `/app/purchases/${purchase.id}`
}
</script>

<template>
  <div class="purchases-page">
    <PageHeader title="Purchases" :summary="summary" />

    <div class="purchases-toolbar" role="search" aria-label="Filter purchases">
      <div class="c-field__control purchases-toolbar__search">
        <AppIcon class="c-field__icon" name="search" />
        <label class="sr-only" for="purchase-search">Search by item or store</label>
        <input
          id="purchase-search"
          v-model="search"
          class="c-input c-input--with-leading"
          type="search"
          placeholder="Search by item or store"
        />
      </div>
      <label class="purchases-filter">
        <span class="sr-only">Status</span>
        <select v-model="status" class="c-select">
          <option value="all">Status: all</option>
          <option value="active">Status: active</option>
          <option value="review">Status: needs review</option>
        </select>
        <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" :size="16" />
      </label>
      <label class="purchases-filter">
        <span class="sr-only">Store</span>
        <select v-model="store" class="c-select">
          <option value="all">Store: all</option>
          <option v-for="merchant in stores" :key="merchant" :value="merchant">
            Store: {{ merchant }}
          </option>
        </select>
        <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" :size="16" />
      </label>
      <label class="purchases-filter">
        <span class="sr-only">Bought</span>
        <select v-model="bought" class="c-select">
          <option value="all">Bought: any time</option>
          <option value="year">Bought: this year</option>
          <option value="twelve">Bought: last 12 months</option>
        </select>
        <AppIcon class="c-field__icon c-field__icon--trailing" name="chevron-down" :size="16" />
      </label>
      <p class="purchases-toolbar__sort t-body-md t-secondary">Sorted by nearest deadline</p>
    </div>

    <p class="sr-only" role="status">{{ pluralize(filtered.length, 'purchase') }} shown</p>

    <EmptyState
      v-if="!appStore.state.purchases.length"
      title="No purchases yet"
      description="Add a receipt or enter a purchase by hand. KeepProof starts counting once you confirm the details."
    >
      <RouterLink class="c-button c-button--secondary" to="/app/purchases/new"
        >Add purchase</RouterLink
      >
    </EmptyState>

    <EmptyState
      v-else-if="!filtered.length"
      title="Nothing matches"
      description="Try another word, or clear the filters to see every purchase."
    >
      <button class="c-button c-button--secondary" type="button" @click="clearFilters">
        Clear filters
      </button>
    </EmptyState>

    <table v-else class="c-table purchases-table">
      <caption class="sr-only">
        Purchases, sorted by nearest deadline
      </caption>
      <thead>
        <tr>
          <th scope="col">Item</th>
          <th scope="col">Bought</th>
          <th scope="col" class="is-numeric">Paid</th>
          <th scope="col">Return by</th>
          <th scope="col">Warranty until</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="purchase in filtered" :key="purchase.id">
          <th scope="row" class="purchases-table__item">
            <RouterLink class="purchases-table__link" :to="rowLink(purchase)">
              <span class="t-body-md-strong">{{ purchaseTitle(purchase) }}</span>
              <span class="t-caption-md t-secondary">{{ purchase.merchant }}</span>
            </RouterLink>
          </th>
          <td>{{ formatDate(purchase.purchaseDate) }}</td>
          <td class="is-numeric t-body-md-strong">
            {{
              purchase.status === 'active'
                ? formatMoney(purchase.totalMinor, purchase.currency)
                : '—'
            }}
          </td>
          <td>
            <template v-if="purchase.status !== 'active'">—</template>
            <span
              v-else-if="purchase.returnDeadline && purchase.returnDeadline.daysLeft >= 0"
              class="purchases-table__date"
              :class="{ 'is-soon': purchase.returnDeadline.daysLeft <= 7 }"
            >
              {{ formatLedgerDate(purchase.returnDeadline.dueOn, today) }}
            </span>
            <span v-else class="t-secondary">closed</span>
          </td>
          <td>
            <template v-if="purchase.status !== 'active'">—</template>
            <span v-else-if="purchase.warrantyDeadline">{{
              formatDate(purchase.warrantyDeadline.dueOn)
            }}</span>
            <span v-else class="t-critical">needs period</span>
          </td>
          <td>
            <KpBadge v-if="statusFor(purchase).tone" :tone="statusFor(purchase).tone">
              {{ statusFor(purchase).label }}
            </KpBadge>
            <span v-else class="purchases-table__status t-caption-strong t-secondary">
              {{ statusFor(purchase).label }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>

    <p v-if="hasFilters && filtered.length" class="purchases-page__clear">
      <button class="c-button c-button--ghost c-button--sm" type="button" @click="clearFilters">
        Clear filters
      </button>
    </p>
  </div>
</template>
