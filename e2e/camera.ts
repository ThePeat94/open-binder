import type { Page } from '@playwright/test'
import { madeUpPictures } from './cardPictures.ts'
import { CAMERAS, type Camera, type Held, imageOf } from './film.ts'
import { test as base } from './fixtures.ts'

type FakeCamera = Window & { showToCamera: (image: string) => Promise<void> }
/** Every `seed` holds the card a little differently, as with the next copy of the same card. */
type Show = (card: Held, seed?: number) => Promise<void>

/** The camera of the page shows what the test wants: a card in the middle or, with null, an empty table. */
export const testWithCamera = base.extend<{ show: Show; camera: Camera }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  pictures: async ({}, use) => use(madeUpPictures),
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  camera: async ({}, use, { project }) => use(project.name === 'desktop' ? 'desktop' : 'phone'),
  page: async ({ page, camera }, use) => {
    await page.addInitScript(fakeCamera, CAMERAS[camera])
    await use(page)
  },
  show: async ({ page, camera }, use) => {
    await use(async (card, seed = 3) => showTo(page, await imageOf(card, seed, camera)))
  },
})

async function showTo(page: Page, image: Buffer): Promise<void> {
  await page.evaluate(
    (data) => (window as unknown as FakeCamera).showToCamera(data),
    `data:image/jpeg;base64,${image.toString('base64')}`,
  )
}

function fakeCamera({ width, height }: { width: number; height: number }): void {
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  const context = canvas.getContext('2d')
  const image = new Image()
  setInterval(() => context?.drawImage(image, 0, 0), 60)
  Object.assign(window, {
    showToCamera: async (data: string) => {
      image.src = data
      await image.decode()
    },
  })
  /** Real cameras take a moment to start, too. */
  const started = () => new Promise((resolve) => setTimeout(resolve, 100))
  navigator.mediaDevices.getUserMedia = () => started().then(() => canvas.captureStream())
}
