<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { addDays, daysBetween, startOfWeek } from '../lib/dates'
import { formatDayMonth, formatDate } from '../lib/format'
import { purchaseTitle, scaleName, type DeadlineEntry } from '../lib/deadlines'

const props = withDefaults(
  defineProps<{ entries: DeadlineEntry[]; today: string; weeks?: number; title?: string }>(),
  { weeks: 12, title: 'Next 12 weeks' },
)

const root = ref<HTMLElement | null>(null)
const width = ref(1344)
let observer: ResizeObserver | undefined

onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth || width.value
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = entry.contentRect.width
  })
  observer.observe(root.value)
})

onBeforeUnmount(() => observer?.disconnect())

const totalDays = computed(() => props.weeks * 7)
// Phones get short labels and month ticks only (4 px per day in the design).
const compact = computed(() => width.value < 560)
const xFor = (isoDate: string): number =>
  (Math.min(Math.max(daysBetween(props.today, isoDate), 0), totalDays.value) / totalDays.value) *
  width.value

const inWindow = computed(() =>
  props.entries.filter((entry) => {
    const offset = daysBetween(props.today, entry.deadline.dueOn)
    return offset >= 0 && offset <= totalDays.value
  }),
)

const labelFor = (entry: DeadlineEntry): string => {
  const name = scaleName(purchaseTitle(entry.purchase), compact.value ? 1 : 2)
  if (compact.value) return name
  const kind = entry.kind === 'warranty' ? ' warranty' : ''
  return `${name}${kind}, ${formatDayMonth(entry.deadline.dueOn)}`
}

// Greedy rows so labels never overlap; the estimate matches 12 px text with 8 px padding.
const marks = computed(() => {
  const rowsEnd: number[] = []
  return inWindow.value.map((entry) => {
    const x = xFor(entry.deadline.dueOn)
    const label = labelFor(entry)
    const labelWidth = label.length * 6.6 + 12
    const alignEnd = x + labelWidth > width.value
    const start = alignEnd ? x - labelWidth : x
    let row = rowsEnd.findIndex((end) => end + 8 <= start)
    if (row === -1) {
      row = rowsEnd.length
      rowsEnd.push(start + labelWidth)
    } else {
      rowsEnd[row] = start + labelWidth
    }
    return { entry, x, label, row, alignEnd }
  })
})

const rows = computed(() => Math.max(1, ...marks.value.map((mark) => mark.row + 1)))

const weekBand = computed(() => {
  const nextWeek = addDays(startOfWeek(props.today), 7)
  return { width: xFor(nextWeek) }
})

const ticks = computed(() => {
  const result: Array<{ x: number; label?: string; major: boolean }> = []
  for (let day = 0; day <= totalDays.value; day += compact.value ? 7 : 1) {
    const iso = addDays(props.today, day)
    const major = day % 7 === 0
    let label: string | undefined
    if (day === 0) label = 'Today'
    else if (major && !compact.value) {
      const previous = addDays(iso, -7)
      label =
        day === 7 || iso.slice(5, 7) !== previous.slice(5, 7)
          ? formatDayMonth(iso)
          : iso.slice(8, 10).replace(/^0/, '')
    } else if (compact.value && iso.slice(5, 7) !== addDays(iso, -7).slice(5, 7)) {
      label = formatDate(iso, { month: 'short' })
    }
    const x = (day / totalDays.value) * width.value
    // Keep month names clear of the "Today" label on narrow scales.
    if (day > 0 && x < 48) label = undefined
    result.push({ x, label, major })
  }
  return result
})

const summary = computed(() =>
  inWindow.value.length
    ? `${props.title}: ${inWindow.value
        .map(
          (entry) =>
            `${purchaseTitle(entry.purchase)} ${entry.kind} ends ${formatDayMonth(entry.deadline.dueOn)}`,
        )
        .join('; ')}.`
    : `${props.title}: nothing ends in this window.`,
)
</script>

<template>
  <section class="c-scale" :aria-label="title">
    <div class="c-scale__header">
      <h2 class="c-scale__title t-heading-lg">{{ title }}</h2>
      <p class="c-scale__legend t-body-md t-secondary" aria-hidden="true">
        <span><span class="c-scale__swatch c-scale__swatch--return"></span> Return window</span>
        <span><span class="c-scale__swatch c-scale__swatch--warranty"></span> Warranty</span>
      </p>
    </div>
    <div
      ref="root"
      class="c-scale__track"
      role="img"
      :aria-label="summary"
      :style="{ '--scale-rows': rows }"
    >
      <span class="c-scale__week" :style="{ width: `${weekBand.width}px` }"></span>
      <span
        v-for="mark in marks"
        :key="mark.entry.deadline.id"
        class="c-scale__mark"
        :class="[`c-scale__mark--${mark.entry.kind}`, { 'c-scale__mark--end': mark.alignEnd }]"
        :style="{ '--mark-x': `${mark.x}px`, '--mark-row': mark.row }"
      >
        <span class="c-scale__label">{{ mark.label }}</span>
      </span>
      <span class="c-scale__axis"></span>
      <span
        v-for="(tick, index) in ticks"
        :key="index"
        class="c-scale__tick"
        :class="{ 'c-scale__tick--major': tick.major }"
        :style="{ '--tick-x': `${tick.x}px` }"
      >
        <span v-if="tick.label" class="c-scale__tick-label">{{ tick.label }}</span>
      </span>
    </div>
  </section>
</template>
