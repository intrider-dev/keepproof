import { computed, reactive, ref } from 'vue'
import type {
  Deadline as ApiDeadline,
  HouseholdCollection,
  InAppNotificationCollection,
  NotificationPreferencesResponse,
  Purchase as ApiPurchase,
  PurchaseCollection,
  PurchaseInput,
  PurchaseResponse,
  ReceiptDocument as ApiReceiptDocument,
  ReceiptDocumentResponse,
  UserResponse,
} from '../api/generated'
import { ApiProblem, apiRequest, createCorrelationId } from '../lib/api'
import { minorToDecimal, parseMoneyToMinor } from '../lib/money'
import { addDays, daysUntil, todayIso } from '../lib/dates'
import {
  defaultNotificationPreferences,
  demoDeadlineFor,
  demoTimezone,
  documentFixtures,
  memberFixtures,
  notificationFixtures,
  purchaseFixtures,
  scheduledReminderFixtures,
} from '../demo/fixtures'
import type {
  CountingConvention,
  Deadline,
  ExtractionField,
  PeriodTerms,
  PeriodUnit,
  HouseholdMember,
  InAppNotification,
  NotificationPreferences,
  Purchase,
  ReceiptDocument,
  ScheduledReminder,
} from '../types'

const clone = <T>(value: T): T => structuredClone(value)

const copyNotificationPreferences = (
  preferences: NotificationPreferences,
): NotificationPreferences => ({
  inApp: preferences.inApp,
  email: preferences.email,
  reminderDays: [...preferences.reminderDays],
  warrantyReminderDays: [...preferences.warrantyReminderDays],
  quietHours: preferences.quietHours,
  quietFrom: preferences.quietFrom,
  quietUntil: preferences.quietUntil,
})

const mapNotificationPreferences = (
  preferences: NotificationPreferencesResponse['data'],
): NotificationPreferences => {
  const quietHours = Boolean(preferences.quiet_hours_start && preferences.quiet_hours_end)

  return {
    inApp: preferences.in_app_enabled,
    email: preferences.email_enabled,
    reminderDays: [...preferences.return_intervals].sort((left, right) => right - left),
    warrantyReminderDays: [...preferences.warranty_intervals].sort((left, right) => right - left),
    quietHours,
    quietFrom: preferences.quiet_hours_start ?? '22:00',
    quietUntil: preferences.quiet_hours_end ?? '07:00',
  }
}

const state = reactive({
  isAuthenticated: false,
  demoMode: false,
  sessionChecked: false,
  user: {
    id: '',
    name: 'Alex Morgan',
    email: 'demo@keepproof.local',
    emailVerified: true,
    householdId: '',
    householdName: 'Morgan household',
    timezone: demoTimezone,
  },
  purchases: clone(purchaseFixtures),
  documents: clone(documentFixtures),
  members: clone(memberFixtures),
  notifications: clone(notificationFixtures),
  scheduledReminders: clone(scheduledReminderFixtures),
  preferences: clone(defaultNotificationPreferences),
})

export type ToastTone = 'success' | 'info' | 'danger'

const lastSyncedAt = ref(0)

const toast = ref<{ message: string; tone: ToastTone } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

const showToast = (message: string, tone: ToastTone = 'success'): void => {
  toast.value = { message, tone }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 4200)
}

const resetFixtures = (): void => {
  state.purchases = clone(purchaseFixtures)
  state.documents = clone(documentFixtures)
  state.members = clone(memberFixtures)
  state.notifications = clone(notificationFixtures)
  state.scheduledReminders = clone(scheduledReminderFixtures)
  state.preferences = clone(defaultNotificationPreferences)
}

const startDemo = (): void => {
  resetFixtures()
  state.isAuthenticated = true
  state.demoMode = true
  state.sessionChecked = true
  state.user.id = 'demo-user'
  state.user.name = 'Alex Morgan'
  state.user.email = 'demo@keepproof.local'
  state.user.emailVerified = true
  state.user.householdId = 'demo-household'
  state.user.householdName = 'Morgan household'
  state.user.timezone = demoTimezone
}

const clearSession = (): void => {
  state.isAuthenticated = false
  state.demoMode = false
  state.sessionChecked = true
  state.user.id = ''
  state.user.name = ''
  state.user.email = ''
  state.user.emailVerified = false
  state.user.householdId = ''
  state.user.householdName = ''
  state.user.timezone = 'UTC'
  state.purchases = []
  state.documents = []
  state.members = []
  state.notifications = []
  state.scheduledReminders = []
  state.preferences = clone(defaultNotificationPreferences)
  lastSyncedAt.value = 0
  toast.value = null
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = undefined
}

const signOut = async (): Promise<void> => {
  if (state.isAuthenticated && !state.demoMode) {
    try {
      await apiRequest<void>('/auth/logout', { method: 'POST' })
    } catch (error) {
      if (!(error instanceof ApiProblem) || error.problem.status !== 401) throw error
    }
  }

  clearSession()
}

const purchaseById = (id: string): Purchase | undefined =>
  state.purchases.find((purchase) => purchase.id === id)

const documentById = (id: string): ReceiptDocument | undefined =>
  state.documents.find((document) => document.id === id)

const createSyntheticUpload = (): string => {
  state.purchases = state.purchases.filter((purchase) => purchase.id !== 'purchase-upload')
  state.documents = state.documents.filter((document) => document.id !== 'document-upload')
  const uploadDate = addDays(todayIso(state.user.timezone), -1)

  const fields: ExtractionField[] = [
    {
      key: 'merchant',
      label: 'Store',
      value: 'Evergreen Market',
      normalizedValue: 'Evergreen Market',
      confidence: 0.98,
      source: 'Receipt heading',
      errors: [],
    },
    {
      key: 'purchaseDate',
      label: 'Purchase date',
      value: uploadDate,
      normalizedValue: uploadDate,
      confidence: 0.95,
      source: 'Purchase date line',
      errors: [],
      type: 'date',
    },
    {
      key: 'orderNumber',
      label: 'Receipt number',
      value: 'EM-1049',
      normalizedValue: 'EM-1049',
      confidence: 0.91,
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
      value: '64.50',
      normalizedValue: '64.50',
      confidence: 0.94,
      source: 'Total line',
      errors: [],
      inputMode: 'decimal',
    },
    {
      key: 'itemName',
      label: 'Item',
      value: 'Travel coffee press',
      normalizedValue: 'Travel coffee press',
      confidence: 0.92,
      source: 'Line before the quantity',
      errors: [],
    },
    {
      key: 'returnPeriod',
      label: 'Return window',
      value: '30',
      normalizedValue: '30',
      confidence: 0.82,
      source: 'Return policy line',
      errors: ['Confirm that the store policy applies to this item.'],
      inputMode: 'numeric',
    },
    {
      key: 'warrantyPeriod',
      label: 'Warranty',
      value: '12',
      normalizedValue: '12',
      confidence: 0.8,
      source: 'Warranty line',
      errors: ['Confirm against the manufacturer documentation if available.'],
      inputMode: 'numeric',
    },
  ]

  state.purchases.unshift({
    id: 'purchase-upload',
    status: 'needs_review',
    merchant: 'Evergreen Market',
    purchaseDate: uploadDate,
    orderNumber: '',
    currency: 'USD',
    totalMinor: 6450,
    country: 'United States',
    notes: '',
    items: [{ id: 'item-upload', name: 'Travel coffee press', quantity: 1, unitPriceMinor: 6450 }],
    documentId: 'document-upload',
    documentName: 'synthetic-evergreen-receipt.png',
    createdAt: new Date().toISOString(),
  })
  state.documents.unshift({
    id: 'document-upload',
    purchaseId: 'purchase-upload',
    filename: 'synthetic-evergreen-receipt.png',
    state: 'needs_review',
    localOnly: true,
    mimeType: 'image/png',
    createdAt: new Date().toISOString(),
    fields,
  })

  return 'document-upload'
}

const confirmDemoExtraction = (
  documentId: string,
  values: Record<string, string>,
  draft = false,
): string => {
  const document = documentById(documentId)
  if (!document) throw new Error('Document not found')
  const purchase = purchaseById(document.purchaseId)
  if (!purchase) throw new Error('Purchase not found')

  purchase.status = draft ? 'draft' : 'active'
  purchase.merchant = values.merchant ?? purchase.merchant
  purchase.purchaseDate = values.purchaseDate ?? purchase.purchaseDate
  purchase.orderNumber = values.orderNumber ?? ''
  purchase.currency = values.currency ?? purchase.currency
  purchase.countryCode = values.country ?? purchase.countryCode
  purchase.country = countryName(values.country ?? purchase.countryCode ?? 'US')
  purchase.totalMinor = parseMoneyToMinor(values.total ?? '', values.currency ?? '') ?? 0
  purchase.items = [
    {
      id: `item-${purchase.id}`,
      name: values.itemName || 'Purchased item',
      quantity: 1,
      unitPriceMinor: purchase.totalMinor,
    },
  ]
  // A period missing from the receipt stays missing; nothing is guessed.
  purchase.returnTerms = optionalDemoTerms(values.returnPeriod, 'days')
  purchase.warrantyTerms = optionalDemoTerms(values.warrantyPeriod, 'months')
  purchase.returnDeadline = purchase.returnTerms
    ? demoDeadlineFor(purchase.id, 'return', purchase.purchaseDate, purchase.returnTerms)
    : undefined
  purchase.warrantyDeadline = purchase.warrantyTerms
    ? demoDeadlineFor(purchase.id, 'warranty', purchase.purchaseDate, purchase.warrantyTerms)
    : undefined
  if (draft) {
    showToast('Draft saved. Nothing is tracked until you save the purchase.', 'info')
    return purchase.id
  }

  purchase.activatedAt = new Date().toISOString()
  purchase.document = {
    id: document.id,
    filename: document.filename,
    mimeType: document.mimeType ?? 'image/png',
    sizeBytes: 182_400,
    retainOriginal: true,
    state: 'ready',
    processedAt: new Date().toISOString(),
  }
  document.state = 'ready'
  showToast('Purchase saved. Its deadlines are active.')
  return purchase.id
}

const addDemoMember = (email: string): void => {
  const name = email
    .split('@')[0]
    .split(/[._-]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
  const member: HouseholdMember = {
    id: `member-${Date.now()}`,
    name,
    email,
    role: 'Member',
    initials: name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  }
  state.members.push(member)
  showToast(`Demo invitation created for ${email}.`)
}

const removeDemoMember = (memberId: string): void => {
  const member = state.members.find((candidate) => candidate.id === memberId)
  state.members = state.members.filter((candidate) => candidate.id !== memberId)
  showToast(`${member?.name ?? 'Member'} removed from the demo household.`)
}

const transferDemoOwnership = (memberId: string): void => {
  const target = state.members.find((candidate) => candidate.id === memberId)
  if (!target || target.role !== 'Member') throw new Error('Choose an existing household member.')
  for (const member of state.members) member.role = member.id === memberId ? 'Owner' : 'Member'
  showToast(`Demo household ownership transferred to ${target.name}.`)
}

const updateDemoPreferences = (preferences: NotificationPreferences): void => {
  state.preferences = copyNotificationPreferences(preferences)
  showToast('Notification preferences saved.')
}

const deleteDemoAccount = (): void => {
  resetFixtures()
  state.isAuthenticated = false
  state.demoMode = false
}

const optionalDemoTerms = (value: string | undefined, unit: PeriodUnit): PeriodTerms | null => {
  const quantity = optionalWholeNumber(value)
  return quantity ? { quantity, unit, countingConvention: 'purchase_day_exclusive' } : null
}

const inputTerms = (
  quantity: number | null | undefined,
  unit: PeriodUnit | null | undefined,
  countingConvention: CountingConvention | undefined,
): PeriodTerms | null =>
  quantity && unit
    ? { quantity, unit, countingConvention: countingConvention ?? 'purchase_day_exclusive' }
    : null

const buildDemoPurchase = (id: string, input: PurchaseInput): Purchase => {
  const returnTerms = inputTerms(
    input.return_period_quantity,
    input.return_period_unit,
    input.return_counting_convention,
  )
  const warrantyTerms = inputTerms(
    input.warranty_period_quantity,
    input.warranty_period_unit,
    input.warranty_counting_convention,
  )
  return {
    id,
    status: 'active',
    merchant: input.merchant,
    purchaseDate: input.purchase_date,
    orderNumber: input.receipt_number ?? '',
    currency: input.currency,
    totalMinor: input.total_minor,
    country: countryName(input.country_region),
    countryCode: input.country_region,
    notes: input.notes ?? '',
    items: input.items.map((item, index) => ({
      id: `item-${id}-${index + 1}`,
      name: item.name,
      quantity: item.quantity,
      unitPriceMinor: item.unit_price_minor ?? 0,
      serialNumber: item.serial_number ?? null,
    })),
    returnTerms,
    warrantyTerms,
    returnDeadline: returnTerms
      ? demoDeadlineFor(id, 'return', input.purchase_date, returnTerms)
      : undefined,
    warrantyDeadline: warrantyTerms
      ? demoDeadlineFor(id, 'warranty', input.purchase_date, warrantyTerms)
      : undefined,
    activatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  }
}

const createDemoManualPurchase = (input: PurchaseInput): string => {
  const purchase = buildDemoPurchase(`purchase-manual-${Date.now()}`, input)
  if (input.save_as_draft) {
    purchase.status = 'draft'
    purchase.activatedAt = null
  }
  state.purchases.unshift(purchase)
  showToast(
    input.save_as_draft
      ? 'Draft saved. Nothing is tracked until you save the purchase.'
      : 'Purchase added. Its deadlines are active.',
    input.save_as_draft ? 'info' : 'success',
  )
  return purchase.id
}

type SessionUserResponse = UserResponse

interface ApiHouseholdMember {
  id: string
  role: 'owner' | 'member'
  user: { id: string; name: string; email: string }
}

interface HouseholdMemberCollection {
  data: ApiHouseholdMember[]
}

interface DashboardResponse {
  data: {
    needs_review: ApiReceiptDocument[]
    scheduled_reminders: Array<{
      id: string
      channel: 'in_app' | 'email'
      status: 'scheduled'
      interval_days: number
      remind_at: string
      deadline: {
        id: string
        kind: 'return' | 'warranty'
        purchase_id: string
        merchant: string
      }
    }>
  }
}

const resetRemoteCollections = (): void => {
  state.purchases = []
  state.documents = []
  state.members = []
  state.notifications = []
  state.scheduledReminders = []
}

const deadlineUrgency = (daysLeft: number): Deadline['urgency'] => {
  if (daysLeft < 0) return 'past'
  if (daysLeft <= 7) return 'soon'
  if (daysLeft <= 30) return 'upcoming'
  return 'later'
}

const mapDeadline = (deadline: ApiDeadline): Deadline => {
  // Calendar days in the profile timezone, matching how the engine counts the deadline.
  const daysLeft = daysUntil(deadline.due_on, state.user.timezone)

  return {
    id: deadline.id,
    type: deadline.kind,
    dueOn: deadline.due_on,
    daysLeft,
    urgency: deadlineUrgency(daysLeft),
    rule: deadline.rule_summary,
    explanation:
      deadline.source === 'manual_override'
        ? `A confirmed manual override sets this deadline to ${deadline.due_on}.`
        : deadline.rule_summary,
    reminders: deadline.reminder_intervals,
    source: deadline.source,
  }
}

const mapTerms = (terms: ApiPurchase['return_terms']): PeriodTerms | null => {
  if (!terms) return null
  const quantity = Number(terms.quantity)
  const unit = terms.unit
  if (!Number.isInteger(quantity) || (unit !== 'days' && unit !== 'months' && unit !== 'years')) {
    return null
  }
  return {
    quantity,
    unit,
    countingConvention:
      terms.counting_convention === 'purchase_day_inclusive'
        ? 'purchase_day_inclusive'
        : 'purchase_day_exclusive',
  }
}

const countryName = (region: string): string => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(region) ?? region
  } catch {
    return region
  }
}

const mapPurchase = (purchase: ApiPurchase): Purchase => {
  const returnDeadline = purchase.deadlines.find((deadline) => deadline.kind === 'return')
  const warrantyDeadline = purchase.deadlines.find((deadline) => deadline.kind === 'warranty')
  const document =
    purchase.documents?.find((candidate) => candidate.retain_original) ?? purchase.documents?.[0]

  return {
    id: purchase.id,
    status: purchase.state,
    merchant: purchase.merchant,
    purchaseDate: purchase.purchase_date,
    orderNumber: purchase.receipt_number ?? '',
    currency: purchase.currency,
    totalMinor: purchase.total_minor,
    country: countryName(purchase.country_region),
    countryCode: purchase.country_region,
    notes: purchase.notes ?? '',
    documentId: document?.id,
    documentName: document?.filename,
    document: document
      ? {
          id: document.id,
          filename: document.filename,
          mimeType: document.mime_type,
          sizeBytes: document.size_bytes,
          retainOriginal: document.retain_original,
          state: document.state,
          processedAt: document.processed_at ?? null,
        }
      : undefined,
    returnTerms: mapTerms(purchase.return_terms),
    warrantyTerms: mapTerms(purchase.warranty_terms),
    manualReturnReason: purchase.manual_return_reason ?? null,
    manualWarrantyReason: purchase.manual_warranty_reason ?? null,
    activatedAt: purchase.activated_at ?? null,
    createdAt: purchase.created_at ?? null,
    items: purchase.items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unitPriceMinor: item.unit_price_minor ?? 0,
      serialNumber: item.serial_number ?? null,
    })),
    returnDeadline: returnDeadline ? mapDeadline(returnDeadline) : undefined,
    warrantyDeadline: warrantyDeadline ? mapDeadline(warrantyDeadline) : undefined,
  }
}

// Extractor sources look like "ocr:TOTAL" or "ocr:document-heading"; show them as receipt places.
const describeSource = (source: string): string => {
  const [kind, label = ''] = source.split(':')
  if (kind === 'ocr') {
    if (label === 'document-heading') return 'Read from the receipt heading'
    if (label === 'line-before-quantity') return 'Read from the item line'
    return `Read from the ${label.replaceAll('-', ' ')} line`
  }
  if (kind === 'llm') return 'Read by the external service you allowed'
  if (kind === 'fixture') return 'Read from the sample receipt'
  if (kind === 'derived') return `Worked out from ${label.replaceAll('-', ' ') || 'other fields'}`
  if (kind === 'manual') return 'Entered by hand'
  return source
}

const remoteField = (
  document: ApiReceiptDocument,
  apiKey: string,
  key: ExtractionField['key'],
  label: string,
  fallback: string,
  options: Pick<ExtractionField, 'inputMode' | 'type'> = {},
): ExtractionField => {
  const field = document.fields.find((candidate) => candidate.key === apiKey)
  const value = field?.normalized_value ?? field?.value ?? fallback

  return {
    key,
    label,
    value,
    normalizedValue: field?.normalized_value ?? value,
    confidence:
      field?.confidence === null || field?.confidence === undefined ? 0 : Number(field.confidence),
    source: field ? describeSource(field.source) : 'Not on this receipt',
    errors: field ? field.validation_errors : [],
    found: Boolean(field && (field.normalized_value ?? field.value)),
    ...options,
  }
}

const mapDocument = (document: ApiReceiptDocument): ReceiptDocument => {
  const currency = remoteField(document, 'currency', 'currency', 'Currency', 'USD')
  const total = remoteField(document, 'total_minor', 'total', 'Total paid', '', {
    inputMode: 'decimal',
  })
  const totalMinor = Number(total.value)
  if (
    total.value &&
    Number.isInteger(totalMinor) &&
    totalMinor >= 0 &&
    !total.value.includes('.')
  ) {
    total.value = minorToDecimal(totalMinor, currency.value)
    total.normalizedValue = total.value
  }

  return {
    id: document.id,
    purchaseId: document.purchase_id,
    filename: document.filename,
    state: document.state === 'ready' ? 'ready' : 'needs_review',
    localOnly: true,
    mimeType: document.mime_type,
    createdAt: document.created_at ?? null,
    fields: [
      remoteField(document, 'merchant', 'merchant', 'Store', ''),
      remoteField(document, 'purchase_date', 'purchaseDate', 'Purchase date', '', {
        type: 'date',
      }),
      remoteField(document, 'receipt_number', 'orderNumber', 'Receipt number', ''),
      currency,
      remoteField(document, 'country_region', 'country', 'Bought in', 'US'),
      total,
      remoteField(document, 'item_name', 'itemName', 'Item', ''),
      remoteField(document, 'return_period_quantity', 'returnPeriod', 'Return window', '', {
        inputMode: 'numeric',
      }),
      remoteField(document, 'warranty_period_quantity', 'warrantyPeriod', 'Warranty', '', {
        inputMode: 'numeric',
      }),
    ],
  }
}

const applyRemoteUser = (response: SessionUserResponse): void => {
  state.isAuthenticated = true
  state.demoMode = false
  state.sessionChecked = true
  state.user.id = response.data.id
  state.user.name = response.data.name
  state.user.email = response.data.email
  state.user.emailVerified = response.data.email_verified
  state.user.timezone = response.data.timezone

  const household = response.data.households?.[0]
  if (household) {
    state.user.householdId = household.id
    state.user.householdName = household.name
  }
}

const hydrateRemoteWorkspace = async (): Promise<void> => {
  if (!state.user.emailVerified) return

  const households = await apiRequest<HouseholdCollection>('/households?per_page=100')
  const household =
    households.data.find((candidate) => candidate.id === state.user.householdId) ??
    households.data[0]
  if (!household) throw new Error('The authenticated account has no household.')

  state.user.householdId = household.id
  state.user.householdName = household.name

  const [purchases, dashboard, members, preferences, notifications] = await Promise.all([
    apiRequest<PurchaseCollection>(`/households/${household.id}/purchases?per_page=100`),
    apiRequest<DashboardResponse>(`/households/${household.id}/dashboard`),
    apiRequest<HouseholdMemberCollection>(`/households/${household.id}/members`),
    apiRequest<NotificationPreferencesResponse>('/notification-preferences'),
    apiRequest<InAppNotificationCollection>('/notifications?per_page=20'),
  ])

  state.purchases = purchases.data.map(mapPurchase)
  state.documents = dashboard.data.needs_review.map(mapDocument)
  for (const document of state.documents) {
    const purchase = state.purchases.find((candidate) => candidate.id === document.purchaseId)
    if (purchase) {
      purchase.documentId = document.id
      purchase.documentName = document.filename
    }
  }
  state.members = members.data.map((membership) => ({
    id: membership.user.id,
    name: membership.user.name,
    email: membership.user.email,
    role: membership.role === 'owner' ? 'Owner' : 'Member',
    initials: membership.user.name
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  }))
  state.scheduledReminders = dashboard.data.scheduled_reminders.map(
    (reminder): ScheduledReminder => ({
      id: reminder.id,
      channel: reminder.channel,
      intervalDays: reminder.interval_days,
      remindAt: reminder.remind_at,
      purchaseId: reminder.deadline.purchase_id,
      merchant: reminder.deadline.merchant,
      kind: reminder.deadline.kind,
    }),
  )
  state.notifications = notifications.data.map((notification): InAppNotification => ({
    id: notification.id,
    purchaseId: notification.data.purchase_id,
    deadlineId: notification.data.deadline_id,
    kind: notification.data.kind,
    merchant: notification.data.merchant,
    dueOn: notification.data.due_on,
    message: notification.data.message,
    readAt: notification.read_at,
    createdAt: notification.created_at,
  }))
  state.preferences = mapNotificationPreferences(preferences.data)
  lastSyncedAt.value = Date.now()
}

/** Re-reads the workspace when the cached copy is older than maxAgeMs (connected mode only). */
const refreshWorkspace = async (maxAgeMs = 30_000): Promise<void> => {
  if (state.demoMode || !state.isAuthenticated || !state.user.emailVerified) return
  if (Date.now() - lastSyncedAt.value < maxAgeMs) return
  await hydrateRemoteWorkspace()
}

const activateRemoteSession = async (response: SessionUserResponse): Promise<boolean> => {
  resetRemoteCollections()
  applyRemoteUser(response)
  if (!response.data.email_verified) return false
  await hydrateRemoteWorkspace()
  return true
}

const restoreSession = async (): Promise<boolean> => {
  if (state.isAuthenticated || state.sessionChecked) return state.isAuthenticated

  try {
    const response = await apiRequest<SessionUserResponse>('/me')
    await activateRemoteSession(response)
    return true
  } catch (error) {
    if (error instanceof ApiProblem && error.problem.status === 401) {
      clearSession()
      return false
    }
    throw error
  }
}

const delay = async (milliseconds: number): Promise<void> =>
  new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds))

const uploadReceipt = async (file?: File, externalAiConsent = false): Promise<string> => {
  if (state.demoMode) return createSyntheticUpload()
  if (!file) throw new Error('Choose a receipt before starting extraction.')
  if (!state.user.householdId) throw new Error('No household is selected.')

  const body = new FormData()
  body.set('receipt', file)
  body.set('external_ai_consent', externalAiConsent ? '1' : '0')
  const response = await apiRequest<ReceiptDocumentResponse>(
    `/households/${state.user.householdId}/receipts`,
    {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': `upload-${createCorrelationId()}` },
    },
  )

  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(attempt === 0 ? 250 : 1000)
    const current = await apiRequest<ReceiptDocumentResponse>(
      `/households/${state.user.householdId}/documents/${response.data.id}`,
    )
    if (current.data.state === 'needs_review' || current.data.state === 'ready') {
      await hydrateRemoteWorkspace()
      if (!state.documents.some((document) => document.id === current.data.id)) {
        state.documents.unshift(mapDocument(current.data))
      }
      return current.data.id
    }
    if (current.data.state === 'failed' || current.data.state === 'quarantined') {
      throw new Error(current.data.user_error ?? 'Receipt processing could not be completed.')
    }
  }

  throw new Error('Receipt processing is still pending. Check the review queue in a moment.')
}

const optionalWholeNumber = (value: string | undefined): number | null => {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

const confirmExtraction = async (
  documentId: string,
  values: Record<string, string>,
  options: { draft?: boolean } = {},
): Promise<string> => {
  const draft = options.draft ?? false
  if (state.demoMode) return confirmDemoExtraction(documentId, values, draft)
  if (!state.user.householdId) throw new Error('No household is selected.')

  const totalMinor = parseMoneyToMinor(values.total ?? '', values.currency ?? '')
  if (totalMinor === undefined) throw new Error('Enter a valid total for the selected currency.')
  const response = await apiRequest<ReceiptDocumentResponse>(
    `/households/${state.user.householdId}/documents/${documentId}/confirmation`,
    {
      method: 'PUT',
      // Drafts may be saved many times, so each save gets its own key; the final save keeps one.
      headers: {
        'Idempotency-Key': draft ? `draft-${documentId}-${Date.now()}` : `confirm-${documentId}`,
      },
      body: JSON.stringify({
        merchant: values.merchant,
        purchase_date: values.purchaseDate,
        timezone: state.user.timezone,
        receipt_number: values.orderNumber || null,
        currency: values.currency?.toUpperCase(),
        total_minor: totalMinor,
        country_region: values.country,
        // A period missing from the receipt stays empty instead of being guessed.
        return_period_quantity: optionalWholeNumber(values.returnPeriod),
        return_period_unit: optionalWholeNumber(values.returnPeriod) ? 'days' : null,
        return_counting_convention: 'purchase_day_exclusive',
        warranty_period_quantity: optionalWholeNumber(values.warrantyPeriod),
        warranty_period_unit: optionalWholeNumber(values.warrantyPeriod) ? 'months' : null,
        warranty_counting_convention: 'purchase_day_exclusive',
        notes: null,
        items: [
          {
            name: values.itemName,
            quantity: 1,
            unit_price_minor: totalMinor,
            serial_number: null,
          },
        ],
        save_as_draft: draft,
      }),
    },
  )

  const purchaseId = response.data.purchase?.id ?? response.data.purchase_id
  await hydrateRemoteWorkspace()
  showToast(
    draft
      ? 'Draft saved. Nothing is tracked until you save the purchase.'
      : 'Purchase saved. Its deadlines are active.',
    draft ? 'info' : 'success',
  )
  return purchaseId
}

const createManualPurchase = async (input: PurchaseInput): Promise<string> => {
  if (state.demoMode) return createDemoManualPurchase(input)
  if (!state.user.householdId) throw new Error('No household is selected.')

  const response = await apiRequest<PurchaseResponse>(
    `/households/${state.user.householdId}/purchases`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
  await hydrateRemoteWorkspace()
  showToast(
    input.save_as_draft
      ? 'Draft saved. Nothing is tracked until you save the purchase.'
      : 'Purchase added. Its deadlines are active.',
    input.save_as_draft ? 'info' : 'success',
  )
  return response.data.id
}

const addMember = async (email: string): Promise<void> => {
  if (state.demoMode) {
    addDemoMember(email)
    return
  }
  if (!state.user.householdId) throw new Error('No household is selected.')

  await apiRequest(`/households/${state.user.householdId}/invitations`, {
    method: 'POST',
    body: JSON.stringify({ email, role: 'member' }),
  })
  showToast(`Invitation sent to ${email}.`)
}

const removeMember = async (memberId: string): Promise<void> => {
  if (state.demoMode) {
    removeDemoMember(memberId)
    return
  }
  if (!state.user.householdId) throw new Error('No household is selected.')

  const member = state.members.find((candidate) => candidate.id === memberId)
  await apiRequest<void>(`/households/${state.user.householdId}/members/${memberId}`, {
    method: 'DELETE',
  })
  state.members = state.members.filter((candidate) => candidate.id !== memberId)
  showToast(`${member?.name ?? 'Member'} removed from the household.`)
}

const transferOwnership = async (memberId: string, password: string): Promise<void> => {
  if (state.demoMode) {
    transferDemoOwnership(memberId)
    return
  }
  if (!state.user.householdId) throw new Error('No household is selected.')

  await apiRequest('/auth/confirm-password', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
  await apiRequest(`/households/${state.user.householdId}/owner`, {
    method: 'PUT',
    body: JSON.stringify({ member_user_id: memberId }),
  })
  await hydrateRemoteWorkspace()
  showToast('Household ownership transferred. Your membership remains active.')
}

const updatePreferences = async (preferences: NotificationPreferences): Promise<void> => {
  if (state.demoMode) {
    updateDemoPreferences(preferences)
    return
  }

  const response = await apiRequest<NotificationPreferencesResponse>('/notification-preferences', {
    method: 'PUT',
    body: JSON.stringify({
      in_app_enabled: preferences.inApp,
      email_enabled: preferences.email,
      return_intervals: preferences.reminderDays,
      warranty_intervals: preferences.warrantyReminderDays,
      quiet_hours_start: preferences.quietHours ? preferences.quietFrom : null,
      quiet_hours_end: preferences.quietHours ? preferences.quietUntil : null,
    }),
  })
  state.preferences = mapNotificationPreferences(response.data)
  showToast('Notification preferences saved.')
}

const markNotificationRead = async (notificationId: string): Promise<void> => {
  const notification = state.notifications.find((candidate) => candidate.id === notificationId)
  if (!notification || notification.readAt) return

  if (state.demoMode) {
    notification.readAt = new Date().toISOString()
    return
  }

  const response = await apiRequest<{ data: { id: string; read_at: string } }>(
    `/notifications/${notificationId}/read`,
    { method: 'PUT' },
  )
  notification.readAt = response.data.read_at
}

const deleteAccount = async (password: string): Promise<void> => {
  if (state.demoMode) {
    deleteDemoAccount()
    return
  }

  await apiRequest('/auth/confirm-password', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
  await apiRequest<void>('/account', { method: 'DELETE' })
  clearSession()
}

const updateProfile = async (profile: {
  name: string
  email: string
  timezone: string
}): Promise<void> => {
  if (state.demoMode) {
    state.user.name = profile.name
    state.user.email = profile.email
    state.user.timezone = profile.timezone
    showToast('Profile saved for this demo session.')
    return
  }

  const response = await apiRequest<SessionUserResponse>('/me', {
    method: 'PATCH',
    body: JSON.stringify(profile),
  })
  applyRemoteUser(response)
  // Deadlines count days in the profile timezone, so a new timezone needs fresh numbers.
  await hydrateRemoteWorkspace()
  showToast('Profile saved.')
}

const renameHousehold = async (name: string): Promise<void> => {
  if (state.demoMode) {
    state.user.householdName = name
    showToast('Household renamed for this demo session.')
    return
  }
  if (!state.user.householdId) throw new Error('No household is selected.')

  await apiRequest(`/households/${state.user.householdId}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  })
  state.user.householdName = name
  showToast('Household renamed.')
}

const deletePurchase = async (purchaseId: string): Promise<void> => {
  if (!state.demoMode) {
    if (!state.user.householdId) throw new Error('No household is selected.')
    await apiRequest<void>(`/households/${state.user.householdId}/purchases/${purchaseId}`, {
      method: 'DELETE',
    })
  }
  state.purchases = state.purchases.filter((purchase) => purchase.id !== purchaseId)
  state.documents = state.documents.filter((document) => document.purchaseId !== purchaseId)
  showToast('Purchase deleted.')
}

const replacePurchase = async (purchaseId: string, input: PurchaseInput): Promise<string> => {
  if (state.demoMode) {
    const index = state.purchases.findIndex((purchase) => purchase.id === purchaseId)
    const existing = state.purchases[index]
    if (!existing) throw new Error('Purchase not found')
    const updated = buildDemoPurchase(purchaseId, input)
    if (input.save_as_draft) {
      updated.status = 'draft'
      updated.activatedAt = null
    }
    updated.document = existing.document
    updated.documentId = existing.documentId
    updated.documentName = existing.documentName
    updated.createdAt = existing.createdAt
    state.purchases.splice(index, 1, updated)
    showToast('Purchase updated. Deadlines were recalculated.')
    return purchaseId
  }
  if (!state.user.householdId) throw new Error('No household is selected.')

  await apiRequest<PurchaseResponse>(
    `/households/${state.user.householdId}/purchases/${purchaseId}`,
    { method: 'PUT', body: JSON.stringify(input) },
  )
  await hydrateRemoteWorkspace()
  showToast('Purchase updated. Deadlines were recalculated.')
  return purchaseId
}

const activePurchases = computed(() =>
  state.purchases.filter((purchase) => purchase.status === 'active'),
)

const reviewDocuments = computed(() =>
  state.documents.filter((document) => document.state === 'needs_review'),
)

const unreadNotifications = computed(() =>
  state.notifications.filter((notification) => notification.readAt === null),
)

export const appStore = {
  state,
  toast,
  activePurchases,
  reviewDocuments,
  unreadNotifications,
  startDemo,
  signOut,
  activateRemoteSession,
  restoreSession,
  hydrateRemoteWorkspace,
  refreshWorkspace,
  showToast,
  purchaseById,
  documentById,
  uploadReceipt,
  confirmExtraction,
  createManualPurchase,
  addMember,
  removeMember,
  transferOwnership,
  updatePreferences,
  markNotificationRead,
  deleteAccount,
  updateProfile,
  renameHousehold,
  deletePurchase,
  replacePurchase,
}
