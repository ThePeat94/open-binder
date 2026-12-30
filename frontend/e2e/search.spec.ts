import type { Page } from '@playwright/test'
import { scryfallCard } from './cards.ts'
import { expect, inMain, panel, search, swipe, test } from './fixtures.ts'
import { answerInParts } from './upstream.ts'

test('finds cards with the search syntax and keeps the search in the link', async ({ page }) => {
  await page.goto('/cards')
  await search(page).fill('c:r mv<=2')
  await expect(inMain(page, '1 card')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Lightning Bolt/ })).toBeVisible()
  await page.reload()
  await expect(search(page)).toHaveValue('c:r mv<=2')
  await expect(inMain(page, '1 card')).toBeVisible()
})

test('explains a wrong search field', async ({ page }) => {
  await page.goto('/cards')
  await search(page).fill('colour:red')
  await expect(page.getByText('“colour” is not a search field.')).toBeVisible()
})

test('filter panel and search bar stay in sync', async ({ page, isMobile }) => {
  await page.goto('/cards')
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  await filters.getByRole('button', { name: 'Red' }).click()
  await filters.getByRole('button', { name: 'Green' }).click()
  await expect(search(page)).toHaveValue('c:rg')
  await filters.getByText('Commander', { exact: true }).click()
  await expect(search(page)).toHaveValue('id:rg')
  await filters.getByRole('button', { name: 'Uncommon' }).click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon')
  await filters.getByText('Missing').click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon -is:owned')
  await search(page).fill('c:u')
  await expect(filters.getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true')
  await expect(filters.getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'false')
  if (isMobile) {
    const show = filters.getByRole('button', { name: 'Show 1 card' })
    await expect(show).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('tooltip')).toBeHidden()
    expect((await show.boundingBox())?.height).toBeGreaterThan(30)
    await show.click()
    await expect(page.getByRole('button', { name: /^Delver of Secrets/ })).toBeVisible()
  }
})

test('a filter shows only what is chosen or everything else', async ({ page, isMobile }) => {
  await page.goto('/cards')
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  const exclude = (filter: string) => filters.getByRole('switch', { name: `Exclude: ${filter}` })
  const type = (name: string) => filters.getByRole('button', { name })

  await type('Creatures').click()
  await expect(search(page)).toHaveValue('t:creature')
  await exclude('Type').click()
  await expect(search(page)).toHaveValue('-t:creature')
  await expect(type('Creatures')).toHaveAttribute('aria-pressed', 'true')
  await type('Instants').click()
  await expect(search(page)).toHaveValue('-t:creature,instant')
  if (isMobile) await expect(filters.getByRole('button', { name: 'Show 1 card' })).toBeVisible()
  else await expect(inMain(page, '1 card')).toBeVisible()
  await type('Creatures').click()
  await type('Instants').click()
  await expect(search(page)).toHaveValue('')
  await expect(exclude('Type')).toBeChecked()
  await type('Lands').click()
  await expect(search(page)).toHaveValue('-t:land')
  await exclude('Type').click()
  await expect(search(page)).toHaveValue('t:land')

  await exclude('Collection').click()
  await expect(exclude('Collection')).toBeChecked()
  await filters.getByRole('button', { name: 'Clear all' }).click()
  await expect(search(page)).toHaveValue('')
  await expect(exclude('Collection')).not.toBeChecked()
})

test('a filter follows the typed text and keeps what it cannot show', async ({ page, app, isMobile }) => {
  await app.createCollection('Binder')
  await app.createCollection('Trade box')
  await page.goto('/cards?q=-s:lea r:rare -r:common')
  const active = page.getByRole('list', { name: 'Active filters' })
  await expect(active.getByRole('listitem')).toHaveText([
    'Without Limited Edition Alpha',
    'Rare',
    'Without Common',
    'Clear all',
  ])
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  const exclude = (filter: string) => filters.getByRole('switch', { name: `Exclude: ${filter}` })
  await expect(exclude('Set')).toBeChecked()
  await expect(filters.getByText('Limited Edition Alpha (LEA)')).toBeVisible()
  await expect(exclude('Rarity')).not.toBeChecked()
  await filters.getByRole('button', { name: 'Mythic' }).click()
  await expect(search(page)).toHaveValue('-s:lea -r:common r:rare,mythic')

  await filters.getByRole('combobox', { name: 'Set' }).fill('alara')
  await page.getByRole('option', { name: 'Alara Reborn (ARB)' }).click()
  await page.keyboard.press('Escape')
  await expect(search(page)).toHaveValue('-r:common r:rare,mythic -s:lea -s=arb')
  await exclude('Set').click()
  await expect(search(page)).toHaveValue('-r:common r:rare,mythic s=lea,arb')

  await search(page).fill('-col=Binder')
  await expect(exclude('Collection')).toBeChecked()
  await filters.getByRole('combobox', { name: 'Collection' }).press('Space')
  await page.getByRole('option', { name: 'Trade box' }).click()
  await expect(search(page)).toHaveValue('-col=Binder -col="Trade box"')
  await page.keyboard.press('Escape')
  await exclude('Collection').click()
  await expect(search(page)).toHaveValue('col=Binder col="Trade box"')
})

test('a filter narrows all alternatives, and a click removes them together', async ({ page, isMobile }) => {
  await page.goto('/cards')
  await search(page).fill('t:elf or t:instant')
  await expect(inMain(page, '2 cards')).toBeVisible()
  const active = page.getByRole('list', { name: 'Active filters' })
  await expect(active.getByRole('listitem')).toHaveText(['Type elf or Instants', 'Clear all'])
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  await filters.getByRole('button', { name: 'Common', exact: true }).click()
  await expect(search(page)).toHaveValue('(t:elf or t:instant) r:common')
  if (isMobile) await filters.getByRole('button', { name: 'Show 1 card' }).click()
  await expect(inMain(page, '1 card')).toBeVisible()
  await active.getByRole('button', { name: 'Remove filter: Type elf or Instants' }).click()
  await expect(search(page)).toHaveValue('r:common')

  await search(page).fill('t:elf or t:instant)')
  await expect(page.getByText('There is no “(” for this “)”.')).toBeVisible()
  await expect(inMain(page, '0 cards')).toBeVisible()
})

test('an old link to a collection still works and says how to write it now', async ({ page, app }) => {
  const collection = await app.createCollection('Trade')
  await app.add('Lightning Bolt', { collectionId: collection })
  await page.goto('/cards?q=in%3DTrade')
  await expect(inMain(page, '1 card')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('In “Trade”')
  await expect(page.getByText('use “col:” instead of “in:”')).toBeVisible()
  await search(page).fill('col=Trade in:lea')
  await expect(inMain(page, '1 card')).toBeVisible()
  await expect(page.getByText('use “col:” instead of “in:”')).toBeHidden()
})

test('a filter clicked right after typing keeps the typed text', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the filters cover the search')
  await page.goto('/cards')
  const filters = page.getByRole('region', { name: 'Filters' })
  await search(page).fill('bolt')
  await filters.getByRole('button', { name: 'Red' }).click()
  await expect(search(page)).toHaveValue('bolt c:r')
  await expect(page).toHaveURL(/q=bolt\+c%3Ar/)
})

test('clearing the filters right after typing also clears the typed text', async ({ page, isMobile }) => {
  await page.clock.install()
  await page.goto('/cards?q=o:damage')
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  const text = filters.getByRole('textbox', { name: 'Rules text' })
  await text.press('End')
  await text.pressSequentially(' to')
  await filters.getByRole('button', { name: 'Clear all' }).click()
  await page.clock.runFor(1000)
  await filters.getByRole('button', { name: 'Red' }).click()
  await expect(page).toHaveURL(/\?q=c%3Ar$/)
  await expect(text).toHaveValue('')
})

test('the filter for rules text allows a pause after a space and leaves out quotes', async ({ page, isMobile }) => {
  await page.goto('/cards')
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const text = page.getByRole('region', { name: 'Filters' }).getByRole('textbox', { name: 'Rules text' })
  await text.pressSequentially('"any ')
  await expect(search(page)).toHaveValue('o:any')
  await expect(text).toHaveValue('any ')
  await text.pressSequentially('target"')
  await expect(search(page)).toHaveValue('o:"any target"')
  await expect(text).toHaveValue('any target')
})

test('shows the active filters above the results and removes them', async ({ page, app }) => {
  await app.createCollection('Binder')
  await page.goto('/cards')
  await page.getByRole('button', { name: 'Red creatures for up to 2 mana' }).click()
  await expect(search(page)).toHaveValue('t:creature c=r mv<=2')
  const active = page.getByRole('list', { name: 'Active filters' })
  await expect(active.getByRole('listitem')).toHaveText(['Creatures', 'Exactly', 'Mana value ≤ 2', 'Clear all'])
  await active.getByRole('button', { name: 'Remove filter: Creatures' }).click()
  await expect(inMain(page, '1 card')).toBeVisible()
  await active.getByRole('button', { name: 'Remove filter: Exactly red' }).click()
  await expect(search(page)).toHaveValue('mv<=2')

  await page.goto('/cards?q=bolt in=Binder&prints=true')
  await expect(page.getByText('No card matches the search and all of these filters.')).toBeVisible()
  await active.getByRole('button', { name: 'Remove filter: In “Binder”' }).click()
  await expect(inMain(page, '2 cards')).toBeVisible()
  await active.getByRole('button', { name: 'Clear all' }).click()
  await expect(active).toBeHidden()
  await expect(search(page)).toHaveValue('bolt')
  await expect(inMain(page, '1 card')).toBeVisible()
})

test('says what to try when no card has the name', async ({ page }) => {
  await page.goto('/cards?q=goblin')
  await page.getByRole('button', { name: 'Search tokens and extras too' }).click()
  await expect(page.getByRole('button', { name: 'Goblin €0.10' })).toBeVisible()
})

test('opens a card, switches the printing and closes with the back button', async ({ page }) => {
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await expect(panel(page).getByRole('heading', { name: 'Lightning Bolt' })).toBeVisible()
  await expect(panel(page).getByText('2 printings')).toBeVisible()
  await panel(page)
    .getByRole('button', { name: /^Limited Edition Alpha/ })
    .click()
  await expect(panel(page).getByRole('definition').first()).toHaveText('€412.50')
  await page.goBack()
  await expect(panel(page)).toBeHidden()
  await expect(search(page)).toHaveValue('bolt')
})

test('adds cards from the results to the chosen collection and takes one back', async ({ page, app }) => {
  await app.createCollection('Binder')
  await app.createCollection('Trade box')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: 'Stays unsorted' }).click()
  await page.getByRole('button', { name: 'Trade box' }).click()
  await page.getByRole('button', { name: 'Adds to Trade box' }).click()
  await page.getByRole('combobox', { name: 'Finish' }).click()
  await page.getByRole('option', { name: 'Foil', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Adds to Trade box Foil' })).toBeVisible()

  const add = page.getByRole('button', { name: 'Add Lightning Bolt' })
  await add.click()
  await expect(page.getByText('“Trade box” now has 1× Lightning Bolt.')).toBeVisible()
  await add.press('Enter')
  await expect(page.getByText('“Trade box” now has 2× Lightning Bolt.')).toBeVisible()
  await expect(page.getByRole('button', { name: /2× Lightning Bolt/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: /1× Lightning Bolt/ })).toBeVisible()
  expect(await app.copies()).toMatchObject([{ finish: 'foil', quantity: 1 }])
})

test('a card on the page of a collection goes to this collection, and the card search keeps its own choice', async ({
  page,
  app,
}) => {
  const id = await app.createCollection('Binder')
  await app.createCollection('Trade box')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await panel(page).getByRole('button', { name: 'Choose finish, language and condition' }).click()
  await page.getByRole('button', { name: 'Binder' }).click()
  await panel(page).getByRole('button', { name: 'Add to “Binder”' }).click()
  await panel(page).getByRole('button', { name: 'Choose finish, language and condition' }).click()
  await page.getByRole('button', { name: 'Trade box' }).click()
  await expect(panel(page).getByRole('button', { name: 'Add to “Trade box”' })).toBeVisible()

  await page.goto(`/collections/${id}`)
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  await panel(page).getByRole('button', { name: 'Add to “Binder”' }).click()
  await expect(page.getByText('“Binder” now has 2× Lightning Bolt.')).toBeVisible()
  await panel(page)
    .getByRole('button', { name: /^Add the printing Limited Edition Alpha/ })
    .click()
  await expect(page.getByText('“Binder” now has 1× Lightning Bolt.')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Choose finish, language and condition' }).click()
  await page.getByRole('button', { name: 'Unsorted' }).click()
  await expect(panel(page).getByRole('button', { name: 'Add to your collection' })).toBeVisible()

  await page.goto('/cards')
  await expect(page.getByRole('button', { name: 'Adds to Trade box' })).toBeVisible()
})

test('adds a card from the table', async ({ page }) => {
  await page.goto('/cards?q=bolt&view=table')
  await page.getByRole('button', { name: 'Add Lightning Bolt' }).click()
  await expect(page.getByText('Your collection now has 1× Lightning Bolt.')).toBeVisible()
  await expect(panel(page)).toBeHidden()
})

test.describe('a card on the phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'wide screens show it beside the page')

  const swipePicture = (page: Page, distance: number) => swipe(panel(page).locator('[data-swipe]'), distance)

  test('covers the page, follows the finger and closes with the back button', async ({ page }) => {
    await page.goto('/sets')
    await page.goto('/cards?sort=name&desc=false')
    await page.getByRole('button', { name: /^Bloodbraid Elf/ }).click()
    await expect(panel(page).getByRole('heading', { name: 'Bloodbraid Elf' })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Add to your collection' })).toBeInViewport({ ratio: 1 })
    const covering = page.evaluate(() => document.elementFromPoint(200, 20)?.closest('section')?.ariaLabel)
    expect(await covering).toBe('Card details')

    await swipePicture(page, -30)
    await expect(panel(page).getByRole('heading', { name: 'Bloodbraid Elf' })).toBeVisible()
    await swipePicture(page, -120)
    await expect(panel(page).getByRole('heading', { name: /Delver of Secrets/ })).toBeVisible()
    await swipePicture(page, -120)
    await expect(panel(page).getByRole('heading', { name: 'Lightning Bolt' })).toBeVisible()
    await swipePicture(page, 120)
    await expect(panel(page).getByRole('heading', { name: /Delver of Secrets/ })).toBeVisible()

    await page.goBack()
    await expect(panel(page)).toBeHidden()
    await expect(page).toHaveURL(/\/cards\?sort=name&desc=false$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/sets$/)
  })
})

test('closing a card leaves no extra step for the back button', async ({ page }) => {
  await page.goto('/sets')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await panel(page)
    .getByRole('button', { name: /^Limited Edition Alpha/ })
    .click()
  await expect(panel(page).getByRole('definition').first()).toHaveText('€412.50')
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(panel(page)).toBeHidden()
  await expect(search(page)).toHaveValue('bolt')
  await page.goBack()
  await expect(page).toHaveURL(/\/sets$/)
})

test('keeps a search that was changed beside an open card', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the card covers the search')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await search(page).fill('sol')
  await expect(page).toHaveURL(/q=sol/)
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(panel(page)).toBeHidden()
  await expect(search(page)).toHaveValue('sol')
})

test('finds one of many printings and adds exactly this one', async ({ page, app }) => {
  await app.addCards(
    Array.from({ length: 12 }, (_, index) =>
      scryfallCard({ name: 'Forest', set: `s${index}`, set_name: `Set ${index}` }),
    ),
  )
  await page.goto('/cards?q=forest')
  await page.getByRole('button', { name: /^Forest/ }).click()
  await expect(panel(page).getByRole('button', { name: /^Set \d/ })).toHaveCount(6)
  await panel(page).getByRole('button', { name: 'Show all 12' }).click()
  await expect(panel(page).getByRole('button', { name: /^Set \d/ })).toHaveCount(12)
  await panel(page).getByRole('textbox', { name: 'Find a printing' }).fill('set 11')
  await panel(page)
    .getByRole('button', { name: /^Add the printing Set 11/ })
    .click()
  await expect(panel(page).getByRole('button', { name: /^Set 11 .*1×$/ })).toBeVisible()
  expect(await app.entries()).toMatchObject([{ card: { setCode: 's11' } }])
})

test('sorts a set by number and shows the numbers', async ({ page, app }) => {
  await app.addCards(
    ['10', '12b', '9', '12a'].map((collector_number) => scryfallCard({ set: 'blb', collector_number })),
  )
  await page.goto('/cards?q=s:blb')
  await page.getByRole('combobox', { name: 'Sort by' }).click()
  await page.getByRole('option', { name: 'Number in set' }).click()
  const numbers = page.getByRole('main').getByText(/^#/)
  await expect(numbers).toHaveText(['#9', '#10', '#12a', '#12b'])
  await page.getByRole('button', { name: 'Sort descending' }).click()
  await expect(numbers).toHaveText(['#12b', '#12a', '#10', '#9'])
})

test('loads more cards while scrolling', async ({ page, app }) => {
  await app.addCards(Array.from({ length: 90 }, (_, index) => scryfallCard({ name: `Zombie ${index}` })))
  await page.goto('/cards?q=zombie')
  await expect(inMain(page, '90 cards')).toBeVisible()
  await expect(async () => {
    await page.mouse.wheel(0, 4000)
    await expect(page.locator('[data-card]')).toHaveCount(90, { timeout: 500 })
  }).toPass()
})

test.describe('first start', () => {
  test.use({ hasCards: false })

  test('loads the card data', async ({ page, app }) => {
    const download = Promise.withResolvers<void>()
    app.scryfall.send = (file) => answerInParts(file, 0.4, download.promise)
    await page.goto('/sets')
    await expect(page.getByRole('heading', { name: 'Welcome to Open Binder' })).toBeVisible()
    await page.goto('/')
    await page.getByRole('button', { name: 'Load all cards' }).click()
    await expect(page.getByText('Loading cards: 40%')).toBeVisible()
    download.resolve()
    await expect(page.getByRole('heading', { name: 'Room for your cards' })).toBeVisible()
  })
})

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'phones have no keyboard')

  test('searches, changes the view, browses and adds cards', async ({ page }) => {
    await page.goto('/cards?sort=name&desc=false')
    await expect(inMain(page, '5 cards')).toBeVisible()
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()
    await page.keyboard.type('t:creature')
    await page.keyboard.press('Enter')
    await expect(inMain(page, '3 cards')).toBeVisible()
    await page.keyboard.press('v')
    await page.getByRole('row', { name: /Bloodbraid Elf/ }).click()
    await expect(panel(page).getByRole('heading', { name: 'Bloodbraid Elf' })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(panel(page).getByRole('heading', { name: /^Delver of Secrets/ })).toBeVisible()
    await page.keyboard.press('+')
    await expect(panel(page).getByText('1× in your collection')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
  })
})

test('the help offers searches to try', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('main').getByRole('button', { name: 'Open', exact: true }).click()
  await page.getByRole('dialog').getByRole('link', { name: 't:goblin or t:elf', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(inMain(page, '1 card')).toBeVisible()
  await expect(search(page)).toHaveValue('t:goblin or t:elf')
})

test('an unknown address leads to the start page', async ({ page }) => {
  await page.goto('/unknown/3')
  await expect(page.getByRole('heading', { name: 'Room for your cards' })).toBeVisible()
})
