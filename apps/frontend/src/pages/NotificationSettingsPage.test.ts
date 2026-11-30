import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { afterEach, describe, expect, it } from 'vitest'
import router from '../router'
import { appStore } from '../stores/app'
import NotificationSettingsPage from './NotificationSettingsPage.vue'

afterEach(() => {
  appStore.startDemo()
})

describe('notification settings', () => {
  it('applies a removed reminder immediately without touching the other deadline kind', async () => {
    appStore.startDemo()
    await router.push('/app/notifications')
    await router.isReady()

    render(NotificationSettingsPage, { global: { plugins: [router] } })

    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: 'Remove the 7 days reminder' }))

    await waitFor(() => expect(appStore.state.preferences.reminderDays).toEqual([3, 1]))
    expect(appStore.state.preferences.warrantyReminderDays).toEqual([30])
    expect(screen.queryByRole('button', { name: 'Remove the 7 days reminder' })).toBeNull()
  })

  it('treats channels as switches that save on toggle', async () => {
    appStore.startDemo()
    await router.push('/app/notifications')
    await router.isReady()

    render(NotificationSettingsPage, { global: { plugins: [router] } })

    const email = screen.getByRole('switch', { name: 'Email to demo@keepproof.local' })
    expect(email.getAttribute('aria-checked')).toBe('true')
    await fireEvent.click(email)

    await waitFor(() => expect(appStore.state.preferences.email).toBe(false))
    expect(email.getAttribute('aria-checked')).toBe('false')
  })
})
