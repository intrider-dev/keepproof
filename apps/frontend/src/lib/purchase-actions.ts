import { ApiProblem, apiDownload, apiRequest } from './api'
import { downloadBlob, downloadTextFile, followPrivateDownload } from './download'
import { appStore } from '../stores/app'
import type { Deadline, Purchase } from '../types'

interface PrivateDownloadResponse {
  data: { url: string; expires_at: string }
}

export const readableError = (error: unknown, fallback: string): string =>
  error instanceof ApiProblem ? error.problem.detail : fallback

const householdPath = (): string => `/households/${appStore.state.user.householdId}`

export const downloadCalendarEvent = async (
  purchase: Purchase,
  deadline: Deadline,
): Promise<void> => {
  if (appStore.state.demoMode) {
    const date = deadline.dueOn.replaceAll('-', '')
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//KeepProof//Demo//EN',
      'BEGIN:VEVENT',
      `UID:${deadline.id}@keepproof.local`,
      `DTSTART;VALUE=DATE:${date}`,
      `SUMMARY:${deadline.type === 'return' ? 'Return deadline' : 'Warranty deadline'} - ${purchase.items[0]?.name ?? purchase.merchant}`,
      `DESCRIPTION:${purchase.merchant} - ${deadline.rule}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    downloadTextFile(`${purchase.id}-${deadline.type}.ics`, ics, 'text/calendar;charset=utf-8')
  } else {
    const blob = await apiDownload(
      `${householdPath()}/purchases/${purchase.id}/deadlines/${deadline.id}/calendar`,
    )
    downloadBlob(`keepproof-${purchase.id}-${deadline.type}.ics`, blob)
  }
  appStore.showToast('Calendar event downloaded.')
}

export const downloadClaimPackage = async (purchase: Purchase): Promise<void> => {
  if (appStore.state.demoMode) {
    downloadTextFile(
      `${purchase.id}-claim-summary.json`,
      JSON.stringify(
        {
          demo_notice:
            'This browser-only summary is synthetic. The connected API adds receipt files to the claim ZIP.',
          purchase,
        },
        null,
        2,
      ),
      'application/json',
    )
    appStore.showToast('Demo claim summary downloaded.')
    return
  }

  const blob = await apiDownload(`${householdPath()}/purchases/${purchase.id}/claim-package`)
  downloadBlob(`keepproof-claim-${purchase.id}.zip`, blob)
  appStore.showToast('Claim package downloaded.')
}

/** Short-lived, same-origin, session-bound link; the URL is never stored. */
export const openOriginalReceipt = async (documentId: string | undefined): Promise<void> => {
  if (!documentId) return
  if (appStore.state.demoMode) {
    appStore.showToast('Connected mode issues an authorized five-minute download link.', 'info')
    return
  }

  const response = await apiRequest<PrivateDownloadResponse>(
    `${householdPath()}/documents/${documentId}/download`,
    { method: 'POST' },
  )
  followPrivateDownload(response.data.url)
  appStore.showToast('Private receipt download started.')
}

export const deleteOriginalReceipt = async (documentId: string): Promise<void> => {
  if (!appStore.state.demoMode) {
    await apiRequest<void>(`${householdPath()}/documents/${documentId}/original`, {
      method: 'DELETE',
    })
    await appStore.hydrateRemoteWorkspace()
  } else {
    for (const purchase of appStore.state.purchases) {
      if (purchase.document?.id === documentId) purchase.document.retainOriginal = false
    }
  }
  appStore.showToast('Original file deleted. The confirmed details stay.')
}

export const retryReceiptProcessing = async (documentId: string): Promise<void> => {
  if (appStore.state.demoMode) {
    appStore.showToast('Sample uploads are already read.', 'info')
    return
  }
  await apiRequest(`${householdPath()}/documents/${documentId}/retry`, { method: 'POST' })
  await appStore.hydrateRemoteWorkspace()
  appStore.showToast('Reading the receipt again.')
}
