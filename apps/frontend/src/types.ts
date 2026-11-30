export type PurchaseStatus = 'active' | 'archived' | 'draft' | 'needs_review'
export type DeadlineType = 'return' | 'warranty'
export type DeadlineUrgency = 'soon' | 'upcoming' | 'later' | 'past'
export type PeriodUnit = 'days' | 'months' | 'years'
export type CountingConvention = 'purchase_day_inclusive' | 'purchase_day_exclusive'

export interface PurchaseItem {
  id: string
  name: string
  quantity: number
  unitPriceMinor: number
  serialNumber?: string | null
}

export interface PeriodTerms {
  quantity: number
  unit: PeriodUnit
  countingConvention: CountingConvention
}

export interface Deadline {
  id: string
  type: DeadlineType
  dueOn: string
  daysLeft: number
  urgency: DeadlineUrgency
  /** Engine summary, e.g. "30 calendar days; purchase day excluded." */
  rule: string
  explanation: string
  reminders: number[]
  source?: 'calculated' | 'manual_override'
}

export interface PurchaseDocumentInfo {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  retainOriginal: boolean
  state: string
  processedAt: string | null
}

export interface Purchase {
  id: string
  status: PurchaseStatus
  merchant: string
  purchaseDate: string
  orderNumber: string
  currency: string
  totalMinor: number
  country: string
  countryCode?: string
  notes: string
  items: PurchaseItem[]
  documentId?: string
  documentName?: string
  document?: PurchaseDocumentInfo
  returnTerms?: PeriodTerms | null
  warrantyTerms?: PeriodTerms | null
  manualReturnReason?: string | null
  manualWarrantyReason?: string | null
  returnDeadline?: Deadline
  warrantyDeadline?: Deadline
  activatedAt?: string | null
  createdAt?: string | null
}

export type ExtractionFieldKey =
  | 'merchant'
  | 'purchaseDate'
  | 'orderNumber'
  | 'currency'
  | 'country'
  | 'total'
  | 'itemName'
  | 'returnPeriod'
  | 'warrantyPeriod'

export interface ExtractionField {
  key: ExtractionFieldKey
  label: string
  value: string
  normalizedValue: string
  confidence: number
  source: string
  errors: string[]
  /** False when the extractor returned nothing for this key. */
  found?: boolean
  inputMode?: 'text' | 'decimal' | 'numeric'
  type?: 'text' | 'date'
}

export interface ReceiptDocument {
  id: string
  purchaseId: string
  filename: string
  state: 'needs_review' | 'ready'
  localOnly: boolean
  fields: ExtractionField[]
  mimeType?: string
  createdAt?: string | null
}

export interface HouseholdMember {
  id: string
  name: string
  email: string
  role: 'Owner' | 'Member'
  initials: string
}

export interface NotificationPreferences {
  inApp: boolean
  email: boolean
  reminderDays: number[]
  warrantyReminderDays: number[]
  quietHours: boolean
  quietFrom: string
  quietUntil: string
}

export interface InAppNotification {
  id: string
  purchaseId: string
  deadlineId: string
  kind: DeadlineType
  merchant: string
  dueOn: string
  message: string
  readAt: string | null
  createdAt: string | null
}

export interface ScheduledReminder {
  id: string
  channel: 'in_app' | 'email'
  intervalDays: number
  remindAt: string
  purchaseId: string
  merchant: string
  kind: DeadlineType
}
