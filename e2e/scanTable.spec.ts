import { createArtworkIndex } from '../server/scan/artworks.ts'
import { insertCards } from '../server/testing/cards.ts'
import { madeUpCard, madeUpPictures } from './cardPictures.ts'
import { CAMERAS, type Lying, testWithFilm } from './film.ts'
import { expect } from './fixtures.ts'

const [FIRST, SECOND, THIRD, UNSEEN] = [1, 5, 3, 8]
const inHolder = (seed: number): Lying => ({ seed, width: 0.42, x: 0.3, y: 0.31 })
const onPile = (seed: number, turn: number): Lying => ({ seed, width: 0.42, x: 0.7, y: 0.68, turn })
const LAST = inHolder(THIRD)

/** Nothing lies in the middle: cards go through a holder in one corner and end on a pile in the other. */
const test = testWithFilm([
  [[], 0.5],
  [[inHolder(FIRST)], 2],
  [[onPile(FIRST, 4)], 1.5],
  [[onPile(FIRST, 4), inHolder(SECOND)], 2],
  [[onPile(FIRST, 4), onPile(SECOND, -3)], 1.5],
  [[onPile(FIRST, 4), onPile(SECOND, -3), LAST], 20],
])

test('counts every card once, wherever it lies and as long as it can be seen', async ({ page, db }, { project }) => {
  insertCards(
    db,
    [FIRST, SECOND, THIRD, UNSEEN].map((seed) => madeUpCard(seed)),
  )
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  const status = page.getByRole('status')
  await expect(status).toContainText('Ossardra Elquil')
  await expect(status).toContainText('Halosul Halnor')
  await expect(status).toContainText('Fenel Nortor')
  await page.waitForTimeout(5000)
  expect(db.prepare('SELECT name, quantity FROM entries JOIN cards ON cards.id = card_id ORDER BY name').all()).toEqual(
    [
      { name: 'Fenel Nortor', quantity: 1 },
      { name: 'Halosul Halnor', quantity: 1 },
      { name: 'Ossardra Elquil', quantity: 1 },
    ],
  )

  /** The outlines of the last card and of the one on top of the pile. */
  const video = page.locator('video')
  const outlines = page.locator('video + svg > g')
  await expect(outlines).toHaveCount(2)
  const isAround = async ({ x, y, width }: Lying) => {
    const image = await video.boundingBox()
    if (!image) throw new Error('There is no camera image.')
    const camera = CAMERAS[project.name === 'desktop' ? 'desktop' : 'phone']
    const cardWidth = (width * Math.min(camera.width, camera.height) * image.width) / camera.width
    const boxes = await Promise.all((await outlines.all()).map((outline) => outline.boundingBox()))
    return boxes.some((box) => {
      if (!box) return false
      const [left, top] = [
        image.x + x * image.width - cardWidth / 2,
        image.y + y * image.height - (cardWidth * 88) / 126,
      ]
      return Math.abs(box.x - left) < 0.05 * cardWidth && Math.abs(box.y - top) < 0.05 * cardWidth
    })
  }
  expect(await isAround(LAST)).toBe(true)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(() => isAround(LAST)).toBe(true)
})
