import { expect, search, test } from './fixtures.ts'

test('switches to German and back, and keeps the choice', async ({ page, isMobile }) => {
  await page.goto('/cards')
  await expect(search(page)).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  if (isMobile) await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('button', { name: 'Deutsch' }).click()
  const searchBox = page.getByRole('textbox', { name: 'Karten suchen' })
  await searchBox.fill('c:pink')
  await expect(page.getByText('„pink“ ist keine Farbe.')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  await page.goto('/decks')
  await expect(page.getByRole('button', { name: 'Deck anlegen' })).toBeVisible()

  await page.goto('/cards')
  if (isMobile) await page.getByRole('button', { name: 'Filter', exact: true }).click()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(search(page)).toBeVisible()
})
