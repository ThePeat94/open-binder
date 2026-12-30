import type { Locator, Page } from '@playwright/test'
import { testWithCamera as test } from './camera.ts'
import { madeUpCard } from './cardPictures.ts'
import { expect } from './fixtures.ts'

const [CARD, OTHER] = [5, 8]
const [NAME, OTHER_NAME] = ['Halosul Halnor', 'Torven Yorzen']
/** So long a card has to be gone before it counts again, with some extra time for a busy computer. */
const AWAY = 2000

const list = (page: Page) => page.getByRole('region', { name: 'Scanned cards' })
const total = (page: Page, cards: string) => list(page).getByRole('heading', { name: new RegExp(`^${cards},`) })
const oneMore = (page: Page, name: string) => list(page).getByRole('button', { name: `${name}: one more` })

test.beforeEach(async ({ app }) => {
  await app.addCards([madeUpCard(CARD), madeUpCard(OTHER)])
  await app.readPictures()
})

test('keeps every card when two windows change the list at the same time', async ({ page, show, context }) => {
  await page.goto('/scan')
  await show(CARD)
  await expect(page.getByRole('status')).toContainText(NAME)
  await show(OTHER)
  await expect(page.getByRole('status')).toContainText(OTHER_NAME)
  await page.getByRole('button', { name: '2 cards scanned' }).click()
  const other = await context.newPage()
  await other.goto('/scan')
  await expect(total(other, '2 cards')).toBeVisible()

  const tapOften = (button: Locator) =>
    button.evaluate(async (element: HTMLElement) => {
      for (let taps = 0; taps < 40; taps++) {
        element.click()
        await new Promise((resolve) => setTimeout(resolve))
      }
    })
  await Promise.all([tapOften(oneMore(page, NAME)), tapOften(oneMore(other, OTHER_NAME))])
  await expect(total(page, '82 cards')).toBeVisible()
  await expect(total(other, '82 cards')).toBeVisible()
  await page.reload()
  await expect(total(page, '82 cards')).toBeVisible()
})

test('says that a card does not count when the device has no space left for it', async ({ page, show }) => {
  await page.goto('/scan')
  await show(CARD)
  await expect(page.getByRole('status')).toContainText(NAME)
  await page.evaluate(() => {
    let filler = ''
    for (let size = 2 ** 24; size >= 1; size /= 2) {
      try {
        localStorage.setItem('filler', filler + ' '.repeat(size))
        filler += ' '.repeat(size)
      } catch {}
    }
  })
  await show(OTHER)
  await expect(page.getByText(/no space left for more scanned cards/)).toBeVisible()
  await expect(page.getByRole('status')).toContainText(NAME)
  await expect(page.getByRole('button', { name: '1 card scanned' })).toBeVisible()

  await page.evaluate(() => localStorage.removeItem('filler'))
  await show(null)
  await page.waitForTimeout(AWAY)
  await show(OTHER, 4)
  await expect(page.getByRole('button', { name: '2 cards scanned' })).toBeVisible()
})

test('scans without storage too, and says that the list will not last', async ({ page, show }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('', 'SecurityError')
        },
      })
    }
  })
  await page.goto('/scan')
  await expect(page.getByText(/your list is gone when you close the page/)).toBeVisible()
  await show(CARD)
  await expect(page.getByRole('status')).toContainText(NAME)
  await page.getByRole('button', { name: '1 card scanned' }).click()
  await expect(list(page).getByText(/your list is gone when you close the page/)).toBeVisible()
  await oneMore(page, NAME).click()
  await expect(total(page, '2 cards')).toBeVisible()
})
