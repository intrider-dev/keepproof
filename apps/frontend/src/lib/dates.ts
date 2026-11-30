// Calendar-date helpers. Deadlines are calendar days in the profile timezone, so every
// calculation works on ISO dates (YYYY-MM-DD) and never on the browser's local midnight.

const dayMs = 86_400_000

export const todayIso = (timezone = 'UTC'): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

const utcTime = (isoDate: string): number => Date.parse(`${isoDate}T00:00:00Z`)

export const daysBetween = (fromIso: string, toIso: string): number =>
  Math.round((utcTime(toIso) - utcTime(fromIso)) / dayMs)

export const addDays = (isoDate: string, days: number): string =>
  new Date(utcTime(isoDate) + days * dayMs).toISOString().slice(0, 10)

export const addPeriod = (
  isoDate: string,
  quantity: number,
  unit: 'days' | 'months' | 'years',
): string => {
  if (unit === 'days') return addDays(isoDate, quantity)

  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return isoDate
  const monthOffset = unit === 'years' ? quantity * 12 : quantity
  const targetMonth = month - 1 + monthOffset
  const targetYear = year + Math.floor(targetMonth / 12)
  const normalizedMonth = ((targetMonth % 12) + 12) % 12
  // Month-end clamp: 31 January + 1 month lands on the last day of February.
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate()
  return new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10)
}

export const daysUntil = (dueOn: string, timezone = 'UTC'): number =>
  daysBetween(todayIso(timezone), dueOn)

/** Monday-based week start for an ISO date. */
export const startOfWeek = (isoDate: string): string => {
  const weekday = new Date(utcTime(isoDate)).getUTCDay()
  return addDays(isoDate, -((weekday + 6) % 7))
}
