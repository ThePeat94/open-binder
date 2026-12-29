import { saveSets } from '../server/releases.ts'
import { insertCards, scryfallCard } from '../server/testing/cards.ts'
import { expect, goToSets, inMain, panel, test } from './fixtures.ts'

test('fills a set and shows what is missing', async ({ page, db, isMobile }) => {
  insertCards(db, [scryfallCard({ name: 'Moldgraf Monstrosity', set: 'isd', set_name: 'Innistrad' })])
  await page.goto('/sets')
  await expect(page.getByRole('heading', { name: 'All sets' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search sets' }).fill('innistrad')
  await page.getByRole('link', { name: /Innistrad/ }).click()
  await expect(page.getByRole('heading', { name: 'Innistrad' })).toBeVisible()
  await expect(inMain(page, '0 of 2')).toBeVisible()
  await page.getByRole('button', { name: 'Add Delver of Secrets // Insectile Aberration' }).click()
  await expect(inMain(page, '1 of 2')).toBeVisible()
  await expect(inMain(page, 'Only 1 is missing')).toBeVisible()
  await page.getByText('Missing (1)').click()
  await expect(page.locator('[data-card]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Add Moldgraf Monstrosity' }).click()
  await expect(page.getByText('You have every card in this set.')).toBeVisible()
  await expect(inMain(page, 'Complete!')).toBeVisible()
  await page.getByRole('button', { name: 'Show all cards' }).click()
  await page.getByRole('button', { name: /^Delver of Secrets/ }).click()
  await expect(panel(page).getByRole('heading', { name: /Delver of Secrets/ })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Close' }).click()

  await goToSets(page, isMobile)
  if (isMobile) await expect(page.getByRole('link', { name: 'Cards', exact: true })).toHaveAttribute('aria-current')
  await expect(page.getByRole('heading', { name: 'Started' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: / of / })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Other sets' })).toBeVisible()
})

test('shows the sets of a release as one', async ({ page, db, isMobile }) => {
  const names = { fra: 'Reality Fracture', frc: 'Reality Fracture Commander', pfra: 'Reality Fracture Promos' }
  for (const [set, set_name] of Object.entries(names)) {
    insertCards(db, [scryfallCard({ name: `Card of ${set}`, set, set_name, released_at: '2026-10-02' })])
  }
  saveSets(
    db,
    Object.entries(names).map(([code, name]) => ({
      code,
      name,
      released_at: '2026-10-02',
      ...(code !== 'fra' && { parent_set_code: 'fra' }),
    })),
  )
  const main = page.getByRole('main')
  const commander = main.getByRole('link', { name: 'Reality Fracture Commander, FRC' })
  await page.goto('/sets')
  await expect(main.getByRole('link', { name: 'Reality Fracture FRA 1 card' })).toBeVisible()
  await expect(commander).toHaveText('FRC')
  await page.getByRole('searchbox', { name: 'Search sets' }).fill('commander')
  await expect(commander).toHaveText('FRCCommander')
  await expect(main.getByRole('link', { name: 'Reality Fracture Promos, PFRA' })).toHaveText('PFRA')
  await commander.click()

  const release = page.getByRole('navigation', { name: 'Sets of Reality Fracture' })
  await expect(page.getByRole('heading', { name: 'Reality Fracture Commander' })).toBeVisible()
  await expect(release.locator('[aria-current]')).toHaveText('FRCCommander')
  await page.getByRole('button', { name: 'Add Card of frc' }).click()
  await release.getByRole('link', { name: 'Reality Fracture, FRA' }).click()
  await expect(page.getByRole('heading', { name: 'Reality Fracture', exact: true })).toBeVisible()
  await expect(release.locator('[aria-current]')).toHaveText('FRAReality Fracture')

  await goToSets(page, isMobile)
  await expect(page.getByRole('heading', { name: 'Started' })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Reality Fracture 0 of 1 cards FRA' })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Reality Fracture Commander, FRC, 1 of 1' })).toBeVisible()
})

test('leads back to the sets from an unknown code', async ({ page }) => {
  await page.goto('/sets/nope')
  await expect(page.getByText('There is no set with the code NOPE.')).toBeVisible()
  await page.getByRole('link', { name: 'All sets' }).click()
  await expect(page).toHaveURL(/\/sets$/)
})
