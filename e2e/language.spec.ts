import { expect, search, test } from './fixtures.ts'

test('switches to German and back, and keeps the choice', async ({ page }) => {
  await page.goto('/cards')
  await expect(search(page)).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.goto('/settings')
  await page.getByText('Deutsch').click()
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible()
  await page.goto('/cards')
  const searchBox = page.getByRole('textbox', { name: 'Karten suchen' })
  await searchBox.fill('c:pink')
  await expect(page.getByText('„pink“ ist keine Farbe.')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  await page.goto('/decks')
  await expect(page.getByRole('button', { name: 'Deck anlegen' })).toBeVisible()

  await page.goto('/settings')
  await page.getByText('English').click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})
