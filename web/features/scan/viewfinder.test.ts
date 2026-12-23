import { describe, expect, it } from 'vitest'
import { placeVideo } from './viewfinder.ts'

const camera = { videoWidth: 1080, videoHeight: 1920 }
const phone = { x: 0, y: 0, width: 400, height: 800 }
const guide = { x: 20, y: 140, width: 360, height: 500 }
const middleOf = ({ x, y, width, height }: typeof phone) => [x + width / 2, y + height / 2]

describe('the camera image', () => {
  it('covers the whole view and no more', () => {
    expect(placeVideo(camera, phone, guide, 1)).toEqual({ x: -25, y: 0, width: 450, height: 800 })
  })

  it('moves its middle to the guide once it is enlarged', () => {
    const place = placeVideo(camera, phone, guide, 1.5)
    expect([place.width, place.height]).toEqual([675, 1200])
    expect(middleOf(place)).toEqual(middleOf(guide))
  })

  it('leaves no gap at the edge, even when the guide is far from the middle', () => {
    expect(placeVideo(camera, phone, { ...guide, y: 0, height: 200 }, 1.1).y).toBeCloseTo(-80)
  })

  it('shows more than the view when it is made smaller', () => {
    const place = placeVideo(camera, phone, guide, 0.8)
    expect(place.width).toBeCloseTo(360)
    expect(place.height).toBeCloseTo(640)
    expect(middleOf(place)[0]).toBeCloseTo(200)
    expect(place.y).toBeGreaterThanOrEqual(0)
  })
})
