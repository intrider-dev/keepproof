import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

// Demo data lives in memory, so tests move through the app with links instead of page.goto().
const navigate = async (page: Page, name: string): Promise<void> => {
  const link = page.getByRole('link', { name, exact: true }).filter({ visible: true }).first()
  if (await link.count()) {
    await link.click()
    return
  }
  await page
    .getByRole('button', { name: /household/ })
    .filter({ visible: true })
    .first()
    .click()
  await page.getByRole('menuitem', { name: new RegExp(`^${name}`) }).click()
}

const openDemo = async (page: Page): Promise<void> => {
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Open the demo' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/this week|This week/)
}

test('local demo goes from a sample receipt to an active deadline', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Try the demo' }).first().click()
  await page.getByRole('button', { name: 'Open the demo' }).click()

  await expect(page.getByRole('heading', { name: /^Return the / })).toBeVisible()
  await page.getByRole('link', { name: 'Add purchase' }).first().click()

  await expect(page.getByRole('heading', { name: 'Add a purchase' })).toBeVisible()
  await page.getByRole('button', { name: 'Try the sample receipt' }).click()

  await expect(page.getByRole('heading', { name: 'Check what we read' })).toBeVisible()
  await expect(page.getByText('Check', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Save purchase' }).click()

  await expect(page.getByRole('heading', { name: 'Travel coffee press' })).toBeVisible()
  await expect(page.getByText(/^Evergreen Market, bought /)).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Add to calendar' }).click()
  expect((await download).suggestedFilename()).toContain('.ics')
})

test('overview, purchases and deadlines have no detectable accessibility violations', async ({
  page,
}) => {
  await openDemo(page)
  for (const destination of ['Overview', 'Purchases', 'Deadlines']) {
    if (destination !== 'Overview') await navigate(page, destination)
    await expect(page.locator('#main-content')).not.toBeEmpty()
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations, destination).toEqual([])
  }
})

test('primary SPA navigation renders every destination and the logo returns to the overview', async ({
  page,
}, testInfo) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await openDemo(page)

  const mobile = testInfo.project.name.includes('mobile')
  const destinations = mobile
    ? [
        { link: 'Purchases', heading: 'Purchases' },
        { link: 'Deadlines', heading: 'Deadlines' },
        { link: 'Household', heading: 'Household' },
      ]
    : [
        { link: 'Purchases', heading: 'Purchases' },
        { link: 'Deadlines', heading: 'Deadlines' },
        { link: 'Household', heading: 'Household' },
        { link: 'Privacy', heading: 'Privacy' },
      ]

  for (const destination of destinations) {
    await page
      .getByRole('link', { name: destination.link, exact: true })
      .filter({ visible: true })
      .first()
      .click()
    await expect(page.getByRole('heading', { level: 1, name: destination.heading })).toBeVisible()
    await expect(page.locator('#main-content')).not.toBeEmpty()
  }

  if (mobile) {
    await page.getByRole('link', { name: 'This week' }).click()
  } else {
    await page.getByRole('link', { name: 'KeepProof overview' }).click()
  }
  await expect(page.getByRole('heading', { name: /^Return the / })).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('theme switches from the account menu without a reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'The account menu is covered on desktop.')
  await openDemo(page)

  await page.getByRole('button', { name: 'Morgan household' }).click()
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('menuitemradio', { name: 'Light' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  expect(await page.evaluate(() => window.localStorage.getItem('keepproof-theme'))).toBe('light')
})

test('search finds a purchase from anywhere with Ctrl K', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'Keyboard shortcut is a desktop affordance.')
  await openDemo(page)

  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'Search purchases and stores' }).fill('lamp')
  await expect(page.getByRole('option', { name: /Linen floor lamp, oak/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Linen floor lamp, oak' })).toBeVisible()
})

test('privacy export works and deleting a shared household is blocked until it is handed over', async ({
  page,
}) => {
  await openDemo(page)
  await navigate(page, 'Privacy')

  const exportDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download sample data (JSON)' }).click()
  expect((await exportDownload).suggestedFilename()).toBe('keepproof-demo-export.json')

  await page.getByRole('link', { name: 'Delete account…' }).click()
  await page.getByLabel('Type DELETE to confirm').fill('delete')
  await expect(page.getByRole('button', { name: 'Delete account' })).toBeDisabled()
  await expect(page.getByText(/Sam shares this household/)).toBeVisible()

  await navigate(page, 'Household')
  await page.getByRole('button', { name: 'Actions for Sam Morgan' }).click()
  await page.getByRole('menuitem', { name: 'Remove Sam' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText('Sam Morgan')).toHaveCount(0)

  await navigate(page, 'Privacy')
  await page.getByRole('link', { name: 'Delete account…' }).click()
  await page.getByLabel('Type DELETE to confirm').fill('delete')
  await page.getByRole('button', { name: 'Delete account' }).click()
  await expect(page.getByText('Your account and its data were deleted.')).toBeVisible()
})

test('a hand-entered purchase can wait as a draft before it is tracked', async ({ page }) => {
  await openDemo(page)
  await page.getByRole('link', { name: 'Add purchase' }).filter({ visible: true }).first().click()
  await page.getByRole('link', { name: 'Enter manually' }).click()

  await expect(page.getByRole('heading', { name: 'Enter a purchase' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Store', exact: true }).fill('Riverside Garden')
  await page.getByLabel('Total paid').fill('34.00')
  await page.getByLabel('Item', { exact: true }).fill('Garden hose reel')
  await page.getByRole('button', { name: 'Save as draft' }).click()

  await expect(page.getByRole('heading', { name: 'Purchases', level: 1 })).toBeVisible()
  const row = page.getByRole('row', { name: /Garden hose reel/ })
  await expect(row.getByText('Draft')).toBeVisible()
  await row.getByRole('link').click()
  await expect(page.getByText('This purchase is a draft.')).toBeVisible()
})
