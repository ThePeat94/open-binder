import { expect, goTo, inMain, panel, test } from './fixtures.ts'

test('leads to the first cards and then shows what is there', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Room for your cards' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create a collection' })).toBeVisible()
  await page.getByRole('link', { name: 'Find a card' }).click()
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await panel(page).getByRole('button', { name: 'Add to your collection' }).click()
  await expect(panel(page).getByText('1× in your collection')).toBeVisible()

  await page.goto('/')
  await expect(inMain(page, '1 card').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Collections' }).getByRole('link', { name: /Unsorted/ })).toBeVisible()
  await page
    .getByRole('region', { name: 'Recently added' })
    .getByRole('button', { name: /Lightning Bolt/ })
    .click()
  await expect(panel(page).getByRole('heading', { name: 'Lightning Bolt' })).toBeVisible()
})

test('does not cut off the cards on the mat', async ({ page, app }) => {
  for (const name of ['Lightning Bolt', 'Sol Ring', 'Bloodbraid Elf', 'Goblin', 'Lim-Dûl the Necromancer'])
    await app.add(name)
  await page.goto('/')
  const mat = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Your collection' }) })
  const card = mat.locator('[style*="--place"]').last()
  await expect(card).toBeVisible()
  // They spread out first.
  await card.evaluate((element) => Promise.all(element.getAnimations().map(({ finished }) => finished)))
  const [inner, outer] = [await card.boundingBox(), await mat.boundingBox()]
  if (!inner || !outer) throw new Error('The mat has no cards.')
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width)
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height)
})

test('shows what is pinned beside the pages', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'phones have no room for it')
  const id = await app.createCollection('Binder', { pinned: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/decks')
  await page.getByRole('navigation', { name: 'Pinned' }).getByRole('link', { name: 'Binder' }).click()
  await expect(page).toHaveURL(`/collections/${id}`)
  await goTo(page, 'Home')
  await expect(page.getByRole('region', { name: 'Collections' }).getByRole('link', { name: /Binder/ })).toBeVisible()
})

test('cannot be shown inside another site', async ({ request }) => {
  for (const path of ['/', '/decks', '/offline.html']) {
    expect((await request.get(path)).headers()['x-frame-options'], path).toBe('DENY')
  }
})

test('offers a way out when a page breaks', async ({ page }) => {
  await page.route('**/api/decks', (route) => route.fulfill({ json: { not: 'a list' } }))
  await page.goto('/decks')
  await expect(page.getByRole('heading', { name: 'This page cannot be shown' })).toBeVisible()
  await page.unroute('**/api/decks')
  await page.getByRole('button', { name: 'Load again' }).click()
  await expect(page.getByRole('heading', { name: 'Your first deck' })).toBeVisible()
})

test('names the open page in the title of the window', async ({ page, app }) => {
  const id = await app.createCollection('Binder')
  await page.goto(`/collections/${id}`)
  await expect(page).toHaveTitle('Binder – Open Binder')
  await goTo(page, 'Cards')
  await expect(page).toHaveTitle('Cards – Open Binder')
  await expect(page.getByRole('heading', { name: 'Cards', level: 1 })).toBeAttached()
  await goTo(page, 'Home')
  await expect(page).toHaveTitle('Open Binder')
})
