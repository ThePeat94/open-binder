import { describe, expect, it } from 'vitest'
import { partOnScreen } from './viewfinder.ts'

const camera = { width: 1080, height: 1920 }
const phone = { width: 400, height: 800 }

describe('the part of the camera image on the screen', () => {
  it('leaves out what does not fit beside the middle', () => {
    expect(partOnScreen(camera, phone, 1)).toEqual({ x: 60, y: 0, width: 960, height: 1920 })
  })

  it('gets smaller when the image is enlarged', () => {
    expect(partOnScreen(camera, phone, 2)).toEqual({ x: 300, y: 480, width: 480, height: 960 })
  })

  it('is everything when the image is smaller than the screen', () => {
    expect(partOnScreen(camera, phone, 0.5)).toEqual({ x: 0, y: 0, ...camera })
  })
})
