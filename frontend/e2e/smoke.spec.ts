import { expect, type Page, test } from '@playwright/test'

import { maliciousPartial } from '../test/fixtures'

async function mockApi(page: Page) {
  await page.route('**/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/v1/lookup', (route) => route.fulfill({ json: maliciousPartial }))
  await page.route(`**/api/v1/lookups/${maliciousPartial.id}`, (route) =>
    route.fulfill({ json: maliciousPartial }),
  )
}

test('look up an indicator and see the verdict', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await mockApi(page)

  await page.goto('/lookup')
  await expect(page.getByRole('status').filter({ hasText: 'API online' }).first()).toBeVisible()

  await page.getByLabel('Indicator of compromise').fill('185.220.101[.]1')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Threat score' })).toHaveAttribute('aria-valuenow', '100')
  await expect(page.getByRole('img', { name: 'Verdict: Malicious' }).first()).toBeVisible()
  await expect(page.getByText('Partial result')).toBeVisible()

  // The permalink opens the stored lookup.
  await page.getByRole('link', { name: 'Permalink' }).click()
  await expect(page).toHaveURL(/\/lookups\/42$/)
  await expect(page.getByRole('heading', { name: 'Lookup #42' })).toBeVisible()

  expect(errors).toEqual([])
})
