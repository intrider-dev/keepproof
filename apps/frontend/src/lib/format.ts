import { currencyFractionDigits } from './money'

// Dates read day-first ("Friday, 7 August"), money follows the purchase currency.
const dateLocale = 'en-GB'
const numberLocale = 'en-US'

const atNoon = (isoDate: string): Date => new Date(`${isoDate}T12:00:00Z`)

export const formatDate = (
  isoDate: string,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
): string =>
  new Intl.DateTimeFormat(dateLocale, { timeZone: 'UTC', ...options }).format(atNoon(isoDate))

/** "7 Aug" */
export const formatDayMonth = (isoDate: string): string =>
  formatDate(isoDate, { day: 'numeric', month: 'short' })

/** "Fri 7 Aug" */
export const formatWeekdayDayMonth = (isoDate: string): string =>
  `${formatDate(isoDate, { weekday: 'short' })} ${formatDayMonth(isoDate)}`

// en-GB drops the comma after the weekday; the design keeps it ("Friday, 7 August").
const withWeekday = (
  isoDate: string,
  weekday: 'long' | 'short',
  rest: Intl.DateTimeFormatOptions,
): string => `${formatDate(isoDate, { weekday })}, ${formatDate(isoDate, rest)}`

/** "Friday, 7 August" */
export const formatLongDate = (isoDate: string): string =>
  withWeekday(isoDate, 'long', { day: 'numeric', month: 'long' })

/** "Wednesday, 8 July 2026" */
export const formatFullDate = (isoDate: string): string =>
  withWeekday(isoDate, 'long', { day: 'numeric', month: 'long', year: 'numeric' })

/** "Wed, 8 July" */
export const formatShortWeekday = (isoDate: string): string =>
  withWeekday(isoDate, 'short', { day: 'numeric', month: 'long' })

/** "8 July 2026" */
export const formatDayMonthYear = (isoDate: string): string =>
  formatDate(isoDate, { day: 'numeric', month: 'long', year: 'numeric' })

/** Same-year dates drop the year: "7 Aug" vs "14 Jun 2027". */
export const formatLedgerDate = (
  isoDate: string,
  todayIsoDate: string,
  withWeekday = false,
): string => {
  if (isoDate.slice(0, 4) !== todayIsoDate.slice(0, 4)) return formatDate(isoDate)
  return withWeekday ? formatWeekdayDayMonth(isoDate) : formatDayMonth(isoDate)
}

export const formatMoney = (minorUnits: number, currency: string): string =>
  new Intl.NumberFormat(numberLocale, { style: 'currency', currency }).format(
    minorUnits / 10 ** (currencyFractionDigits(currency) ?? 2),
  )

export const formatNumber = (value: number): string =>
  new Intl.NumberFormat(numberLocale).format(value)

const plural = new Intl.PluralRules(numberLocale)

/** pluralize(1, 'day') -> "1 day", pluralize(5, 'day') -> "5 days" */
export const pluralize = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${formatNumber(count)} ${plural.select(count) === 'one' ? singular : pluralForm}`

const smallNumbers = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']

/** Headline numerals: "Two returns", "12 returns". */
export const countWord = (count: number): string => smallNumbers[count] ?? formatNumber(count)

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return pluralize(bytes, 'byte')
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const deadlineDistance = (daysLeft: number): string => {
  if (daysLeft < 0) return 'Closed'
  if (daysLeft === 0) return 'Today'
  return pluralize(daysLeft, 'day')
}

export const confidencePercent = (confidence: number): string =>
  new Intl.NumberFormat(numberLocale, { style: 'percent', maximumFractionDigits: 0 }).format(
    confidence,
  )
