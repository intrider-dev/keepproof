<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon, { type IconName } from './AppIcon.vue'
import KpBadge from './KpBadge.vue'
import { appStore } from '../stores/app'
import { formatDate, formatMoney, pluralize } from '../lib/format'
import { purchaseTitle } from '../lib/deadlines'

const open = defineModel<boolean>({ required: true })
const router = useRouter()
const dialog = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const activeIndex = ref(0)
const listId = `search-results-${useId()}`

interface SearchOption {
  id: string
  group: 'Purchases' | 'Stores' | 'Actions'
  icon: IconName
  title: string
  detail?: string
  badge?: { tone: 'attention' | 'neutral'; label: string }
  meta?: string
  to: string | { path: string; query: Record<string, string> }
}

const normalized = computed(() => query.value.trim().toLowerCase())

const options = computed<SearchOption[]>(() => {
  const term = normalized.value
  if (!term) return []

  const purchases = appStore.state.purchases
    .filter((purchase) =>
      [purchase.merchant, purchase.orderNumber, ...purchase.items.map((item) => item.name)]
        .join(' ')
        .toLowerCase()
        .includes(term),
    )
    .slice(0, 5)
    .map((purchase): SearchOption => {
      const returnLeft = purchase.returnDeadline?.daysLeft ?? -1
      return {
        id: `purchase-${purchase.id}`,
        group: 'Purchases',
        icon: 'receipt-text',
        title: purchaseTitle(purchase),
        detail: `${purchase.merchant}, ${formatDate(purchase.purchaseDate, { day: 'numeric', month: 'long', year: 'numeric' })}, ${formatMoney(purchase.totalMinor, purchase.currency)}`,
        badge:
          returnLeft >= 0 && returnLeft <= 7
            ? { tone: 'attention', label: `${pluralize(returnLeft, 'day')} to return` }
            : undefined,
        meta:
          returnLeft < 0 && purchase.warrantyDeadline && purchase.warrantyDeadline.daysLeft >= 0
            ? `Warranty until ${formatDate(purchase.warrantyDeadline.dueOn)}`
            : undefined,
        to: `/app/purchases/${purchase.id}`,
      }
    })

  const stores = new Map<string, number>()
  for (const purchase of appStore.state.purchases) {
    if (purchase.merchant.toLowerCase().includes(term)) {
      stores.set(purchase.merchant, (stores.get(purchase.merchant) ?? 0) + 1)
    }
  }
  const storeOptions = [...stores.entries()].slice(0, 3).map(([merchant, count]): SearchOption => ({
    id: `store-${merchant}`,
    group: 'Stores',
    icon: 'house',
    title: merchant,
    detail: pluralize(count, 'purchase'),
    to: { path: '/app/purchases', query: { q: merchant } },
  }))

  const actions: SearchOption[] = [
    {
      id: 'action-add',
      group: 'Actions',
      icon: 'plus',
      title: 'Add purchase',
      to: '/app/purchases/new',
    },
    {
      id: 'action-all',
      group: 'Actions',
      icon: 'search',
      title: `Show all results for “${query.value.trim()}”`,
      to: { path: '/app/purchases', query: { q: query.value.trim() } },
    },
  ]

  return [...purchases, ...storeOptions, ...actions]
})

const groups = computed(() =>
  (['Purchases', 'Stores', 'Actions'] as const)
    .map((name) => ({ name, items: options.value.filter((option) => option.group === name) }))
    .filter((group) => group.items.length),
)

watch(normalized, () => {
  activeIndex.value = 0
})

watch(open, async (isOpen) => {
  await nextTick()
  if (isOpen && dialog.value && !dialog.value.open) {
    query.value = ''
    dialog.value.showModal()
    input.value?.focus()
  } else if (!isOpen && dialog.value?.open) {
    dialog.value.close()
  }
})

const close = (): void => {
  open.value = false
}

const choose = async (option: SearchOption | undefined): Promise<void> => {
  if (!option) return
  close()
  await router.push(option.to)
}

const onKeydown = (event: KeyboardEvent): void => {
  const count = options.value.length
  if (!count) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % count
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + count) % count
  } else if (event.key === 'Enter') {
    event.preventDefault()
    void choose(options.value[activeIndex.value])
  }
}

const optionIndex = (option: SearchOption): number => options.value.indexOf(option)
</script>

<template>
  <dialog ref="dialog" class="search-dialog" aria-label="Search" @close="close" @click.self="close">
    <div class="search-dialog__field">
      <AppIcon name="search" />
      <input
        ref="input"
        v-model="query"
        class="search-dialog__input"
        type="search"
        role="combobox"
        aria-label="Search purchases and stores"
        aria-autocomplete="list"
        :aria-expanded="options.length > 0"
        :aria-controls="listId"
        :aria-activedescendant="options[activeIndex]?.id"
        placeholder="Search by item, store or receipt number"
        autocomplete="off"
        @keydown="onKeydown"
      />
      <kbd class="search-dialog__kbd">Esc</kbd>
    </div>

    <div :id="listId" class="search-dialog__results" role="listbox" aria-label="Results">
      <template v-for="group in groups" :key="group.name">
        <p class="search-dialog__group" role="presentation">{{ group.name }}</p>
        <div
          v-for="option in group.items"
          :id="option.id"
          :key="option.id"
          class="search-dialog__option"
          role="option"
          :aria-selected="optionIndex(option) === activeIndex"
          @click="choose(option)"
          @mousemove="activeIndex = optionIndex(option)"
        >
          <AppIcon :name="option.icon" />
          <span class="search-dialog__text">
            <span class="t-body-md-strong">{{ option.title }}</span>
            <span v-if="option.detail" class="t-caption-md t-secondary">{{ option.detail }}</span>
          </span>
          <KpBadge v-if="option.badge" :tone="option.badge.tone">{{ option.badge.label }}</KpBadge>
          <span v-else-if="option.meta" class="t-caption-md t-secondary">{{ option.meta }}</span>
        </div>
      </template>
      <p v-if="normalized && !options.length" class="search-dialog__empty">Nothing matches.</p>
    </div>

    <p class="search-dialog__hint">
      <span>Up and Down to move</span>
      <span>Enter to open</span>
      <span>Ctrl K to search from anywhere</span>
    </p>
  </dialog>
</template>
