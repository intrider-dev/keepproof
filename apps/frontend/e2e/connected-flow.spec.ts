import { readFile } from 'node:fs/promises'
import { expect, type BrowserContext, type Page, test } from '@playwright/test'

const connected = process.env.CONNECTED_E2E === 'true'
const mailpitBaseUrl = process.env.MAILPIT_BASE_URL ?? 'http://127.0.0.1:8025'
const publicOrigin = process.env.PLAYWRIGHT_PUBLIC_ORIGIN ?? 'http://localhost:8080'
const password = 'E2eSecure!2026'

interface HouseholdCollection {
  data: Array<{ id: string }>
}

const statefulHeaders = (page: Page): Record<string, string> => {
  const origin = new URL(page.url()).origin

  return {
    Accept: 'application/json',
    Origin: origin,
    Referer: `${origin}/`,
  }
}

const uniqueEmail = (label: string): string =>
  `e2e-${label}-${Date.now()}-${Math.random().toString(16).slice(2)}@keepproof.test`

const dateInTimezone = (timezone: string): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? ''

  return `${value('year')}-${value('month')}-${value('day')}`
}

const addCalendarDays = (date: string, days: number): string => {
  const value = new Date(`${date}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)

  return value.toISOString().slice(0, 10)
}

// Matches the purchase page: "Friday, 7 August".
const displayDate = (date: string): string => {
  const value = new Date(`${date}T12:00:00Z`)
  const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' }).format(
    value,
  )
  const dayMonth = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(value)
  return `${weekday}, ${dayMonth}`
}

const verificationUrlFromMailpit = async (page: Page, email: string): Promise<string> => {
  const deadline = Date.now() + 30_000

  while (Date.now() < deadline) {
    const response = await page.request.get(
      `${mailpitBaseUrl}/view/latest.html?query=${encodeURIComponent(`to:${email}`)}`,
    )
    if (response.ok()) {
      const html = await response.text()
      const match = html.match(/https?:\/\/[^"' <]+\/api\/v1\/email\/verify\/[^"' <]+/i)
      if (match) return match[0].replaceAll('&amp;', '&')
    }

    await page.waitForTimeout(500)
  }

  throw new Error(`Mailpit did not receive a verification link for ${email}.`)
}

const registerAndVerify = async (page: Page, name: string, email: string): Promise<string> => {
  await page.goto('/register')
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible()
  const verificationUrl = await verificationUrlFromMailpit(page, email)
  await page.goto(verificationUrl)
  // A new household starts empty, so the overview opens on its empty state.
  await expect(page.getByRole('heading', { name: 'Nothing to track yet' })).toBeVisible()

  const response = await page.request.get('/api/v1/households?per_page=10', {
    headers: statefulHeaders(page),
  })
  expect(response.ok()).toBe(true)
  const households = (await response.json()) as HouseholdCollection
  expect(households.data).toHaveLength(1)

  return households.data[0].id
}

const closeContext = async (context: BrowserContext): Promise<void> => {
  try {
    await context.close()
  } catch {
    // Preserve the original assertion failure if browser cleanup also fails.
  }
}

const cookieValue = async (context: BrowserContext, name: string): Promise<string> => {
  const cookie = (await context.cookies()).find((candidate) => candidate.name === name)
  if (!cookie) throw new Error(`Expected the ${name} browser cookie to exist.`)

  return cookie.value
}

test.describe('connected receipt lifecycle', () => {
  test.skip(!connected, 'Runs against the Docker Compose application with real infrastructure.')

  test('verified account can activate deadlines and another household cannot read them', async ({
    browser,
  }) => {
    test.setTimeout(150_000)
    const baseURL = process.env.PLAYWRIGHT_BASE_URL
    const ownerContext = await browser.newContext({ baseURL, acceptDownloads: true })
    const ownerPage = await ownerContext.newPage()
    const ownerEmail = uniqueEmail('owner')
    let memberContext: BrowserContext | undefined

    try {
      const householdId = await registerAndVerify(ownerPage, 'Morgan', ownerEmail)
      const purchaseDate = dateInTimezone('America/New_York')
      const returnDeadline = addCalendarDays(purchaseDate, 30)

      await ownerPage.getByRole('link', { name: 'Add purchase' }).first().click()
      await expect(ownerPage.getByRole('heading', { name: 'Add a purchase' })).toBeVisible()
      await ownerPage.getByRole('button', { name: 'Try the sample receipt' }).click()

      await expect(ownerPage.getByRole('heading', { name: 'Check what we read' })).toBeVisible({
        timeout: 75_000,
      })
      await ownerPage.getByLabel('Purchase date', { exact: true }).fill(purchaseDate)
      await ownerPage.getByRole('button', { name: 'Save purchase' }).click()

      await expect(ownerPage.getByText(/^Northstar Home, bought /)).toBeVisible()
      await expect(
        ownerPage.getByRole('heading', { name: displayDate(returnDeadline) }),
      ).toBeVisible()
      const purchaseId = new URL(ownerPage.url()).pathname.split('/').at(-1)
      expect(purchaseId).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/i)

      const calendarDownloadPromise = ownerPage.waitForEvent('download')
      await ownerPage.getByRole('button', { name: 'Add to calendar' }).click()
      const calendarDownload = await calendarDownloadPromise
      expect(calendarDownload.suggestedFilename()).toMatch(/\.ics$/)
      const calendarPath = await calendarDownload.path()
      expect(calendarPath).not.toBeNull()
      const calendar = await readFile(calendarPath as string, 'utf8')
      expect(calendar).toContain('BEGIN:VCALENDAR')
      expect(calendar).toContain('UID:')
      expect(calendar).toContain(
        'KeepProof records supplied terms and does not provide legal advice.',
      )

      const claimDownloadPromise = ownerPage.waitForEvent('download')
      await ownerPage.getByRole('button', { name: 'More actions' }).click()
      await ownerPage.getByRole('menuitem', { name: 'Download claim package' }).click()
      const claimDownload = await claimDownloadPromise
      expect(claimDownload.suggestedFilename()).toMatch(/\.zip$/)
      const claimPath = await claimDownload.path()
      expect(claimPath).not.toBeNull()
      const claim = await readFile(claimPath as string)
      expect(claim.subarray(0, 2).toString('ascii')).toBe('PK')

      const receiptLinkResponsePromise = ownerPage.waitForResponse(
        (response) =>
          response.url().endsWith('/download') && response.request().method() === 'POST',
      )
      const receiptDownloadPromise = ownerPage.waitForEvent('download')
      await ownerPage.getByRole('button', { name: 'Receipt actions' }).click()
      await ownerPage.getByRole('menuitem', { name: 'Download original' }).click()
      const receiptLinkResponse = await receiptLinkResponsePromise
      expect(receiptLinkResponse.status()).toBe(200)
      const receiptLink = (await receiptLinkResponse.json()) as {
        data: { url: string; expires_at: string }
      }
      expect(receiptLink.data.url).toMatch(/^\/api\/v1\/receipt-downloads\//)
      expect(receiptLink.data.url).not.toContain('object-storage')
      const receiptDownload = await receiptDownloadPromise
      expect(receiptDownload.suggestedFilename()).toBe('receipt.png')
      const receiptPath = await receiptDownload.path()
      expect(receiptPath).not.toBeNull()
      const receipt = await readFile(receiptPath as string)
      expect(receipt.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )

      await ownerPage.goto('/app/dashboard')
      await expect(ownerPage.getByRole('heading', { name: /^Return the / })).toBeVisible()
      const dashboard = await ownerPage.request.get(`/api/v1/households/${householdId}/dashboard`, {
        headers: statefulHeaders(ownerPage),
      })
      expect(dashboard.ok()).toBe(true)
      const dashboardBody = (await dashboard.json()) as {
        data: { scheduled_reminders: unknown[] }
      }
      expect(dashboardBody.data.scheduled_reminders.length).toBeGreaterThan(0)

      memberContext = await browser.newContext({ baseURL })
      const memberPage = await memberContext.newPage()
      await registerAndVerify(memberPage, 'Riley', uniqueEmail('outsider'))

      const hiddenHousehold = await memberPage.request.get(`/api/v1/households/${householdId}`, {
        headers: statefulHeaders(memberPage),
      })
      expect(hiddenHousehold.status()).toBe(404)

      const hiddenPurchase = await memberPage.request.get(
        `/api/v1/households/${householdId}/purchases/${purchaseId}`,
        { headers: statefulHeaders(memberPage) },
      )
      expect(hiddenPurchase.status()).toBe(404)
    } finally {
      if (memberContext) await closeContext(memberContext)
      await closeContext(ownerContext)
    }
  })

  test('configured public origin can establish, rotate, and revoke a stateful login session', async ({
    browser,
  }) => {
    test.setTimeout(90_000)
    const baseURL = process.env.PLAYWRIGHT_BASE_URL
    const context = await browser.newContext({ baseURL })
    const page = await context.newPage()
    const email = uniqueEmail('public-origin-login')

    try {
      await registerAndVerify(page, 'Taylor', email)
      await page.getByRole('button', { name: /household/ }).click()
      await page.getByRole('menuitem', { name: 'Sign out' }).click()
      await expect(
        page.getByRole('heading', { name: 'Know the last day you can return it' }),
      ).toBeVisible()

      await page.request.get('/sanctum/csrf-cookie', {
        headers: {
          Accept: 'application/json',
          Origin: publicOrigin,
          Referer: `${publicOrigin}/login`,
        },
      })
      const sessionBeforeLogin = await cookieValue(context, 'laravel-session')
      const xsrfToken = decodeURIComponent(await cookieValue(context, 'XSRF-TOKEN'))
      const login = await page.request.post('/api/v1/auth/login', {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Origin: publicOrigin,
          Referer: `${publicOrigin}/login`,
          'X-XSRF-TOKEN': xsrfToken,
        },
        data: { email, password },
      })

      expect(login.status(), await login.text()).toBe(200)
      const sessionAfterLogin = await cookieValue(context, 'laravel-session')
      expect(sessionAfterLogin).not.toBe(sessionBeforeLogin)

      const me = await page.request.get('/api/v1/me', {
        headers: {
          Accept: 'application/json',
          Origin: publicOrigin,
          Referer: `${publicOrigin}/app/dashboard`,
        },
      })
      const meBody = (await me.json()) as { data: { email: string } }
      expect(me.status(), JSON.stringify(meBody)).toBe(200)
      expect(meBody.data.email).toBe(email)

      await page.goto('/app/dashboard')
      await expect(page.getByRole('heading', { name: 'Nothing to track yet' })).toBeVisible()

      const authenticatedSession = await cookieValue(context, 'laravel-session')
      const logoutResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/v1/auth/logout') && response.request().method() === 'POST',
      )
      await page.getByRole('button', { name: /household/ }).click()
      await page.getByRole('menuitem', { name: 'Sign out' }).click()
      const logout = await logoutResponsePromise

      expect(logout.status()).toBe(204)
      await expect(
        page.getByRole('heading', { name: 'Know the last day you can return it' }),
      ).toBeVisible()
      const anonymousSession = await cookieValue(context, 'laravel-session')
      expect(anonymousSession).not.toBe(authenticatedSession)

      const revoked = await page.request.get('/api/v1/me', {
        headers: {
          Accept: 'application/json',
          Origin: publicOrigin,
          Referer: `${publicOrigin}/login`,
        },
      })
      expect(revoked.status()).toBe(401)
    } finally {
      await closeContext(context)
    }
  })
})
