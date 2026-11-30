import { expect, test } from '@playwright/test'

// Reference screenshots for docs and review, taken in both themes from the synthetic demo.
for (const theme of ['light', 'dark'] as const) {
  test(`capture product references in the ${theme} theme`, async ({ page }, testInfo) => {
    await page.addInitScript((value) => {
      window.localStorage.setItem('keepproof-theme', value)
    }, theme)

    await page.goto('/')
    await expect(
      page.getByRole('heading', { name: 'Know the last day you can return it' }),
    ).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.screenshot({
      path: testInfo.outputPath(`landing-${theme}.png`),
      fullPage: true,
      animations: 'disabled',
    })

    await page.goto('/demo')
    await page.getByRole('button', { name: 'Open the demo' }).click()
    await expect(page.getByRole('heading', { name: /^Return the / })).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath(`overview-${theme}.png`),
      fullPage: true,
      animations: 'disabled',
    })

    await page.getByRole('link', { name: 'View purchase' }).click()
    await expect(page.getByRole('heading', { name: 'Linen floor lamp, oak' })).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath(`purchase-${theme}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  })
}
