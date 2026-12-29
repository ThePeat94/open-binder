import { expect, it } from 'vitest'
import { partOnScreen } from './cameraImage.ts'

it('knows which part of the camera image is on the screen', () => {
  const phone = { width: 400, height: 800 }
  expect(partOnScreen({ width: 1080, height: 1920 }, phone)).toEqual({ x: 60, y: 0, width: 960, height: 1920 })
  expect(partOnScreen({ width: 1000, height: 4000 }, phone)).toEqual({ x: 0, y: 1000, width: 1000, height: 2000 })
})
