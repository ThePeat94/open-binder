import type { Locator } from '@playwright/test'
import sharp from 'sharp'
import { scryfallCard } from './cards.ts'
import { expect, inMain, test } from './fixtures.ts'

const LONG_NAME = 'Everything for the next long evening with friends'

test('names the artists of every cover', async ({ page, app }) => {
  const [mystic, elves] = ['Wesley Burt', 'Chris Rahn'].map((artist) => scryfallCard({ name: `By ${artist}`, artist }))
  await app.addCards([mystic, elves].flatMap((card) => card ?? []))
  await app.createCollection('Box', { coverCardId: mystic?.id ?? '' })
  await app.createCollection('Binder', { coverCardId: elves?.id ?? '' })
  await page.goto('/collections/all')
  await expect(inMain(page, 'Art: Chris Rahn, Wesley Burt')).toBeVisible()

  await app.add('By Wesley Burt')
  await page.goto('/sets/tst')
  await expect(inMain(page, 'Art: Wesley Burt')).toBeVisible()
})

test('keeps the text on a white cover readable', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'on wide screens the art is beside the text')
  const card = scryfallCard({ name: 'Snow', artist: 'Wesley Burt', set_name: LONG_NAME })
  await app.addCards([card])
  const note = 'A note that needs the whole width of the phone and more than one line.'
  const cover = { note, coverCardId: card.id }
  const collection = await app.createCollection(LONG_NAME, { ...cover, color: 'amber' })
  await app.add(card, { collectionId: collection })
  const deck = await app.createDeck({ name: LONG_NAME, format: 'modern' })
  await app.changeDeck(deck, [{ cardId: card.id, section: 'main', quantity: 1 }])
  const white = await sharp({ create: { width: 488, height: 680, channels: 3, background: '#ffffff' } })
    .webp()
    .toBuffer()
  await page.route('https://cards.scryfall.io/**', (route) => route.fulfill({ body: white, contentType: 'image/webp' }))

  const main = page.getByRole('main')
  for (const path of [`/collections/${collection}`, '/collections/all', '/sets/tst', `/decks/${deck}`]) {
    await page.goto(path)
    const mat = main.locator('section').filter({ has: page.getByRole('heading', { level: 1 }) })
    await expect(mat.getByText('Art: Wesley Burt')).toBeVisible()
    expect(await lowestContrast(mat), path).toBeGreaterThan(4.5)
  }
  await page.goto('/collections')
  expect(await lowestContrast(main.getByRole('link', { name: LONG_NAME }).first())).toBeGreaterThan(4.5)
})

/** Between any text in this area and the brightest spot behind it. */
async function lowestContrast(area: Locator): Promise<number> {
  await expect(area.locator('img').first()).toHaveJSProperty('complete', true)
  const texts = await area.evaluate((element) => {
    const origin = element.getBoundingClientRect()
    const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const found = []
    while (nodes.nextNode()) {
      const range = document.createRange()
      range.selectNodeContents(nodes.currentNode)
      const parent = nodes.currentNode.parentElement as Element
      for (const { left, top, width, height } of range.getClientRects())
        found.push({
          color: getComputedStyle(parent).color,
          left: left - origin.left,
          top: top - origin.top,
          width,
          height,
        })
    }
    return found
  })
  await area.page().addStyleTag({
    content: '* { color: transparent !important; text-shadow: none !important; transition: none !important }',
  })
  const { data, info } = await sharp(await area.screenshot({ scale: 'css' }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const contrasts = texts.flatMap(({ color, left, top, width, height }) => {
    const ink = luminance((color.match(/\d+/g) ?? []).map(Number))
    const found: number[] = []
    for (let y = Math.max(0, Math.round(top)); y < Math.min(info.height, top + height); y++)
      for (let x = Math.max(0, Math.round(left)); x < Math.min(info.width, left + width); x++) {
        const at = (y * info.width + x) * 3
        const behind = luminance([...data.subarray(at, at + 3)])
        found.push((Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05))
      }
    return found
  })
  return contrasts.reduce((lowest, contrast) => Math.min(lowest, contrast), Number.POSITIVE_INFINITY)
}

const luminance = ([red = 0, green = 0, blue = 0]: number[]) =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
const linear = (value: number) =>
  value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
