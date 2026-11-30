import { addDays, addPeriod, daysBetween, todayIso } from '../lib/dates'
import type {
  Deadline,
  DeadlineType,
  DeadlineUrgency,
  HouseholdMember,
  InAppNotification,
  NotificationPreferences,
  PeriodTerms,
  Purchase,
  ReceiptDocument,
  ScheduledReminder,
} from '../types'

// Synthetic demo household. Dates are relative to today in the demo timezone so the
// overview, the 12-week scale and reminders always show live-looking data.
export const demoTimezone = 'America/New_York'
const today = todayIso(demoTimezone)
const day = (offset: number): string => addDays(today, offset)

export const demoUrgency = (daysLeft: number): DeadlineUrgency => {
  if (daysLeft < 0) return 'past'
  if (daysLeft <= 7) return 'soon'
  if (daysLeft <= 30) return 'upcoming'
  return 'later'
}

export const demoDueDate = (purchaseDate: string, terms: PeriodTerms): string => {
  const due = addPeriod(purchaseDate, terms.quantity, terms.unit)
  return terms.countingConvention === 'purchase_day_inclusive' ? addDays(due, -1) : due
}

export const demoDeadlineFor = (
  purchaseId: string,
  kind: DeadlineType,
  purchaseDate: string,
  terms: PeriodTerms,
): Deadline => {
  const dueOn = demoDueDate(purchaseDate, terms)
  const daysLeft = daysBetween(today, dueOn)
  const counting =
    terms.countingConvention === 'purchase_day_inclusive'
      ? 'purchase day included'
      : 'purchase day excluded'
  return {
    id: `deadline-${purchaseId}-${kind}`,
    type: kind,
    dueOn,
    daysLeft,
    urgency: demoUrgency(daysLeft),
    rule: `${terms.quantity} calendar ${terms.unit}; ${counting}.`,
    explanation: 'Synthetic demo preview. The connected API returns the authoritative rule trace.',
    reminders: kind === 'return' ? [7, 3, 1] : [30],
    source: 'calculated',
  }
}

const days = (quantity: number): PeriodTerms => ({
  quantity,
  unit: 'days',
  countingConvention: 'purchase_day_exclusive',
})

const months = (quantity: number): PeriodTerms => ({
  quantity,
  unit: 'months',
  countingConvention: 'purchase_day_exclusive',
})

interface DemoPurchaseSeed {
  id: string
  merchant: string
  purchaseDate: string
  orderNumber: string
  totalMinor: number
  notes: string
  items: Purchase['items']
  returnTerms: PeriodTerms
  warrantyTerms: PeriodTerms
  documentName: string
  documentMime: string
  documentBytes: number
}

const buildPurchase = (seed: DemoPurchaseSeed): Purchase => ({
  id: seed.id,
  status: 'active',
  merchant: seed.merchant,
  purchaseDate: seed.purchaseDate,
  orderNumber: seed.orderNumber,
  currency: 'USD',
  totalMinor: seed.totalMinor,
  country: 'United States',
  countryCode: 'US',
  notes: seed.notes,
  items: seed.items,
  documentId: `document-${seed.id}`,
  documentName: seed.documentName,
  document: {
    id: `document-${seed.id}`,
    filename: seed.documentName,
    mimeType: seed.documentMime,
    sizeBytes: seed.documentBytes,
    retainOriginal: true,
    state: 'ready',
    processedAt: `${addDays(seed.purchaseDate, 1)}T14:10:00Z`,
  },
  returnTerms: seed.returnTerms,
  warrantyTerms: seed.warrantyTerms,
  returnDeadline: demoDeadlineFor(seed.id, 'return', seed.purchaseDate, seed.returnTerms),
  warrantyDeadline: demoDeadlineFor(seed.id, 'warranty', seed.purchaseDate, seed.warrantyTerms),
  activatedAt: `${addDays(seed.purchaseDate, 1)}T14:12:00Z`,
  createdAt: `${addDays(seed.purchaseDate, 1)}T14:08:00Z`,
})

// The robot vacuum warranty ends 73 days from today; work back to its purchase date.
const vacuumPurchased = addPeriod(day(73), -12, 'months')
const headphonesPurchased = addPeriod(day(315), -12, 'months')

export const purchaseFixtures: Purchase[] = [
  buildPurchase({
    id: 'purchase-lamp',
    merchant: 'Northstar Home',
    purchaseDate: day(-26),
    orderNumber: 'NH-20418-0731',
    totalMinor: 13950,
    notes:
      'Box and packing kept in the storage room. Northstar wants the lamp back with the original shade.',
    items: [
      {
        id: 'item-lamp',
        name: 'Linen floor lamp, oak',
        quantity: 1,
        unitPriceMinor: 12900,
        serialNumber: 'NH-LMP-88213',
      },
      { id: 'item-bulb', name: 'Bulb E27 2700K', quantity: 1, unitPriceMinor: 1050 },
    ],
    returnTerms: days(30),
    warrantyTerms: months(24),
    documentName: 'northstar-receipt.pdf',
    documentMime: 'application/pdf',
    documentBytes: 1_258_291,
  }),
  buildPurchase({
    id: 'purchase-kettle',
    merchant: 'North & Pine',
    purchaseDate: day(-14),
    orderNumber: 'NP-48217',
    totalMinor: 6400,
    notes: 'Gift for the kitchen. Keep the box until the return window closes.',
    items: [
      { id: 'item-kettle', name: 'Pour-over electric kettle', quantity: 1, unitPriceMinor: 6400 },
    ],
    returnTerms: days(21),
    warrantyTerms: months(12),
    documentName: 'north-pine-receipt.jpg',
    documentMime: 'image/jpeg',
    documentBytes: 846_102,
  }),
  buildPurchase({
    id: 'purchase-chair',
    merchant: 'Office Works',
    purchaseDate: day(-2),
    orderNumber: 'OW-77120',
    totalMinor: 38900,
    notes: '',
    items: [{ id: 'item-chair', name: 'Ergonomic desk chair', quantity: 1, unitPriceMinor: 38900 }],
    returnTerms: days(30),
    warrantyTerms: months(60),
    documentName: 'office-works-order.pdf',
    documentMime: 'application/pdf',
    documentBytes: 402_113,
  }),
  buildPurchase({
    id: 'purchase-vacuum',
    merchant: 'Westfield Electronics',
    purchaseDate: vacuumPurchased,
    orderNumber: 'WE-90731',
    totalMinor: 49900,
    notes: 'Warranty claims go through the maker, not the store.',
    items: [{ id: 'item-vacuum', name: 'Robot vacuum S7', quantity: 1, unitPriceMinor: 49900 }],
    returnTerms: days(30),
    warrantyTerms: months(12),
    documentName: 'westfield-vacuum.png',
    documentMime: 'image/png',
    documentBytes: 640_220,
  }),
  buildPurchase({
    id: 'purchase-headphones',
    merchant: 'Westfield Electronics',
    purchaseDate: headphonesPurchased,
    orderNumber: 'WE-91802',
    totalMinor: 27900,
    notes: 'Noise-cancelling headphones for travel.',
    items: [
      {
        id: 'item-headphones',
        name: 'QuietArc wireless headphones',
        quantity: 1,
        unitPriceMinor: 27900,
      },
    ],
    returnTerms: days(30),
    warrantyTerms: months(12),
    documentName: 'westfield-headphones.jpg',
    documentMime: 'image/jpeg',
    documentBytes: 512_640,
  }),
  {
    id: 'purchase-review',
    status: 'needs_review',
    merchant: 'Harbor Hardware',
    purchaseDate: day(-2),
    orderNumber: '',
    currency: 'USD',
    totalMinor: 4890,
    country: 'United States',
    countryCode: 'US',
    notes: '',
    documentId: 'document-review',
    documentName: 'harbor-hardware-receipt.png',
    items: [{ id: 'item-review', name: 'Cordless drill', quantity: 1, unitPriceMinor: 4890 }],
    createdAt: `${day(-2)}T10:20:00Z`,
  },
]

export const documentFixtures: ReceiptDocument[] = [
  {
    id: 'document-review',
    purchaseId: 'purchase-review',
    filename: 'harbor-hardware-receipt.png',
    state: 'needs_review',
    localOnly: true,
    mimeType: 'image/png',
    createdAt: `${day(-2)}T10:20:00Z`,
    fields: [
      {
        key: 'merchant',
        label: 'Store',
        value: 'Harbor Hardware',
        normalizedValue: 'Harbor Hardware',
        confidence: 0.97,
        source: 'Receipt heading',
        errors: [],
      },
      {
        key: 'purchaseDate',
        label: 'Purchase date',
        value: day(-2),
        normalizedValue: day(-2),
        confidence: 0.95,
        source: 'Purchase date line',
        errors: [],
        type: 'date',
      },
      {
        key: 'orderNumber',
        label: 'Receipt number',
        value: 'HH-55120',
        normalizedValue: 'HH-55120',
        confidence: 0.93,
        source: 'Receipt line',
        errors: [],
      },
      {
        key: 'currency',
        label: 'Currency',
        value: 'USD',
        normalizedValue: 'USD',
        confidence: 0.99,
        source: 'Total line',
        errors: [],
      },
      {
        key: 'country',
        label: 'Bought in',
        value: 'US',
        normalizedValue: 'US',
        confidence: 0.92,
        source: 'Household settings',
        errors: [],
      },
      {
        key: 'total',
        label: 'Total paid',
        value: '48.90',
        normalizedValue: '48.90',
        confidence: 0.81,
        source: 'Total line',
        errors: ['Faint print on the total line. Compare with the paper receipt.'],
        inputMode: 'decimal',
      },
      {
        key: 'itemName',
        label: 'Item',
        value: 'Cordless drill',
        normalizedValue: 'Cordless drill',
        confidence: 0.91,
        source: 'Line before the quantity',
        errors: [],
      },
      {
        key: 'returnPeriod',
        label: 'Return window',
        value: '30',
        normalizedValue: '30',
        confidence: 0.78,
        source: 'Return policy line',
        errors: ['The policy text is small. Confirm the number of days.'],
        inputMode: 'numeric',
      },
      {
        key: 'warrantyPeriod',
        label: 'Warranty',
        value: '24',
        normalizedValue: '24',
        confidence: 0.9,
        source: 'Warranty line',
        errors: [],
        inputMode: 'numeric',
      },
    ],
  },
]

export const memberFixtures: HouseholdMember[] = [
  {
    id: 'member-alex',
    name: 'Alex Morgan',
    email: 'demo@keepproof.local',
    role: 'Owner',
    initials: 'AM',
  },
  {
    id: 'member-sam',
    name: 'Sam Morgan',
    email: 'sam@example.test',
    role: 'Member',
    initials: 'SM',
  },
]

export const defaultNotificationPreferences: NotificationPreferences = {
  inApp: true,
  email: true,
  reminderDays: [7, 3, 1],
  warrantyReminderDays: [30],
  quietHours: false,
  quietFrom: '22:00',
  quietUntil: '08:00',
}

export const notificationFixtures: InAppNotification[] = [
  {
    id: 'notification-kettle-return',
    purchaseId: 'purchase-kettle',
    deadlineId: 'deadline-purchase-kettle-return',
    kind: 'return',
    merchant: 'North & Pine',
    dueOn: day(7),
    message: '7 days left to return the pour-over electric kettle.',
    readAt: null,
    createdAt: `${today}T13:00:00Z`,
  },
]

export const scheduledReminderFixtures: ScheduledReminder[] = [
  {
    id: 'reminder-lamp-three-days',
    channel: 'email',
    intervalDays: 3,
    remindAt: `${day(1)}T13:00:00Z`,
    purchaseId: 'purchase-lamp',
    merchant: 'Northstar Home',
    kind: 'return',
  },
]
