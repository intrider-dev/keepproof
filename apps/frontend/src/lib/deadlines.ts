import type { Deadline, DeadlineType, PeriodTerms, Purchase } from '../types'
import { formatDate, formatDayMonth, formatDayMonthYear, pluralize } from './format'

export interface DeadlineEntry {
  purchase: Purchase
  deadline: Deadline
  kind: DeadlineType
}

/** Every deadline of active purchases, soonest first. */
export const deadlineEntries = (purchases: Purchase[]): DeadlineEntry[] =>
  purchases
    .filter((purchase) => purchase.status === 'active')
    .flatMap((purchase) =>
      [purchase.returnDeadline, purchase.warrantyDeadline]
        .filter((deadline): deadline is Deadline => Boolean(deadline))
        .map((deadline) => ({ purchase, deadline, kind: deadline.type })),
    )
    .sort((left, right) => left.deadline.dueOn.localeCompare(right.deadline.dueOn))

export const openEntries = (entries: DeadlineEntry[]): DeadlineEntry[] =>
  entries.filter((entry) => entry.deadline.daysLeft >= 0)

export const closedEntries = (entries: DeadlineEntry[]): DeadlineEntry[] =>
  entries.filter((entry) => entry.deadline.daysLeft < 0).reverse()

/** Item that names the purchase: first item, falling back to the store. */
export const purchaseTitle = (purchase: Purchase): string =>
  purchase.items[0]?.name?.trim() || purchase.merchant

/**
 * Short, sentence-case item name for headlines ("Linen floor lamp, oak" -> "linen floor lamp").
 * Word-based on purpose: there is no separate short-name field in the purchase model.
 */
export const shortItemName = (name: string, maxWords = 4): string => {
  const head = name.split(/[,(;]/)[0]?.trim() || name.trim()
  const words = head.split(/\s+/).slice(0, maxWords)
  return words
    .map((word, index) =>
      index === 0 && word.length > 1 && word !== word.toUpperCase()
        ? word.charAt(0).toLowerCase() + word.slice(1)
        : word,
    )
    .join(' ')
}

/**
 * Label for the 12-week scale: the noun at the end of the item name, without model numbers
 * ("Linen floor lamp, oak" -> "Floor lamp", "Robot vacuum S7" -> "Robot vacuum").
 */
export const scaleName = (name: string, words: number): string => {
  const head = name.split(/[,(;]/)[0]?.trim() || name.trim()
  const tokens = head.split(/\s+/).filter((token) => !/\d/.test(token))
  const picked = (tokens.length ? tokens : head.split(/\s+/)).slice(-words).join(' ')
  return picked.charAt(0).toUpperCase() + picked.slice(1).toLowerCase()
}

const unitLabel = (terms: PeriodTerms): string => {
  const singular = terms.unit.replace(/s$/, '')
  return pluralize(terms.quantity, singular)
}

/** "30 days from 8 Jul" for the ledger. */
export const shortRule = (purchase: Purchase, kind: DeadlineType, today: string): string => {
  const terms = kind === 'return' ? purchase.returnTerms : purchase.warrantyTerms
  const deadline = kind === 'return' ? purchase.returnDeadline : purchase.warrantyDeadline
  if (deadline?.source === 'manual_override') return 'Set by hand'
  if (!terms) return deadline?.rule ?? ''
  const sameYear = purchase.purchaseDate.slice(0, 4) === today.slice(0, 4)
  const from = sameYear ? formatDayMonth(purchase.purchaseDate) : formatDate(purchase.purchaseDate)
  return `${unitLabel(terms)} from ${from}`
}

/**
 * Plain-language rule for the ticket and purchase page, built from the confirmed terms:
 * "30 calendar days after 8 July, purchase day not counted."
 */
export const ruleSentence = (purchase: Purchase, kind: DeadlineType): string => {
  const deadline = kind === 'return' ? purchase.returnDeadline : purchase.warrantyDeadline
  const reason = kind === 'return' ? purchase.manualReturnReason : purchase.manualWarrantyReason
  if (deadline?.source === 'manual_override') {
    return `Set by hand to ${formatDayMonthYear(deadline.dueOn)}${reason ? `: ${reason}` : '.'}`
  }

  const terms = kind === 'return' ? purchase.returnTerms : purchase.warrantyTerms
  if (!terms) return deadline?.rule ?? ''
  const date = formatDate(purchase.purchaseDate, { day: 'numeric', month: 'long' })
  const counting =
    terms.countingConvention === 'purchase_day_inclusive'
      ? 'purchase day counted'
      : 'purchase day not counted'
  return `${pluralize(terms.quantity, `calendar ${terms.unit.replace(/s$/, '')}`)} after ${date}, ${counting}.`
}

/** Where the terms came from and when the person confirmed them. */
export const provenanceSentence = (purchase: Purchase): string => {
  const confirmed = purchase.activatedAt
    ? ` on ${formatDate(purchase.activatedAt.slice(0, 10), { day: 'numeric', month: 'long' })}`
    : ''
  return purchase.document
    ? `Terms read from the receipt and confirmed by you${confirmed}.`
    : `Terms entered by hand${confirmed}.`
}

export const remindersSentence = (days: number[], channels: string): string => {
  if (!days.length) return 'No reminders'
  const sorted = [...days].sort((left, right) => right - left)
  const list =
    sorted.length === 1
      ? pluralize(sorted[0] ?? 0, 'day')
      : `${sorted.slice(0, -1).join(', ')} and ${pluralize(sorted.at(-1) ?? 0, 'day')}`
  return `${sorted.length === 1 ? 'Reminder' : 'Reminders'} ${list} before${channels ? `, ${channels}` : ''}`
}

export const kindLabel = (kind: DeadlineType): string => (kind === 'return' ? 'Return' : 'Warranty')

/** Headline for the nearest deadline: "Return the linen floor lamp". */
export const ticketTitle = (entry: DeadlineEntry): string => {
  const item = shortItemName(purchaseTitle(entry.purchase))
  return entry.kind === 'return' ? `Return the ${item}` : `Warranty on the ${item}`
}
