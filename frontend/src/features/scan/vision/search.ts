import { CARD_RATIO, moveCorners, type Point, type Quad, type Rectangle } from '../../../shared/scan/geometry.ts'
import { type Brightness, differentBits, formatHash, hashArtwork, parseHash } from '../../../shared/scan/hash.ts'
import { findCrops } from './crops.ts'
import { findPlaces, LARGEST_CARD } from './findPlaces.ts'
import { SEARCH_HEIGHT, SEARCH_WIDTH, searchArea, toPhoto, toSearchImage } from './outline.ts'
import { isSamePlace, type Place, placeOf } from './place.ts'
import { createPlan } from './plan.ts'
import { createSteadyCheck } from './steady.ts'
import type { Crop, Look, Wanted } from './vision.ts'

export type Photo = {
  width: number
  height: number
  /** Scales a part of the photo to the given size. The part may reach beyond the photo. */
  cut(area: Rectangle, width: number, height: number): Promise<Brightness>
}

/** A card may stick out of the view by about so much of its width, as long as its middle is inside. */
const SURROUNDINGS = 0.2

/** Searches one image after another: roughly in a small version of the whole view, then closely where a card may lie. */
export function createSearch() {
  const isSteady = createSteadyCheck()
  const plan = createPlan()
  let turn = 0

  return async (photo: Photo, isNew: boolean, view: Rectangle, wanted: Wanted): Promise<Look | null> => {
    const { known, again = [], onlyChanges = false } = wanted
    const largest = Math.min(view.width, view.height * CARD_RATIO)
    const area = enlarge(view, SURROUNDINGS * largest, photo)
    const scale = LARGEST_CARD / largest
    const overview = await photo.cut(area, Math.round(area.width * scale), Math.round(area.height * scale))
    const hasChanged = isNew && !isSteady(overview)
    if (onlyChanges && !hasChanged) return null

    const toOverview = ({ x, y }: Point) => ({ x: (x - area.x) * scale, y: (y - area.y) * scale })
    const still = known.map(({ corners, hash, maxChange }) => {
      const now = hashArtwork(overview, moveCorners(corners, toOverview))
      return differentBits(now, parseHash(hash)) <= maxChange ? formatHash(now) : null
    })
    const visible = { ...toOverview(view), width: view.width * scale, height: view.height * scale }
    const places = findPlaces(overview, visible).map(({ x, y, width }) => ({
      x: area.x + x / scale,
      y: area.y + y / scale,
      width: width / scale,
    }))
    /** The next card is mostly laid where the last one was. */
    const latest = known.at(-1)
    const first = [...again, ...(latest ? [latest.corners] : [])].map(placeOf)
    const next = plan(
      places,
      known.filter((_, index) => still[index]).map(({ corners }) => placeOf(corners)),
      first.filter((place) => isInside(place, view)),
    )

    const found: Crop[][] = []
    for (const place of next.places) {
      const before = again.filter((corners) => isSamePlace(placeOf(corners), place))
      const crops = await lookClosely(photo, place, before, turn)
      if (crops.length) found.push(crops)
    }
    turn++
    return { found, still, share: next.share, hasChanged }
  }
}

/** A card that lies still is recognised best with the corners of the last image, given in `before`. */
async function lookClosely(photo: Photo, { x, y, width }: Place, before: Quad[], turn: number): Promise<Crop[]> {
  const height = width / CARD_RATIO
  const area = searchArea({ x: x - width / 2, y: y - height / 2, width, height })
  const image = await photo.cut(area, SEARCH_WIDTH, SEARCH_HEIGHT)
  const crops = findCrops(image, turn).map(({ corners, hash, score }) => ({
    corners: toPhoto(corners, area),
    hash: formatHash(hash),
    score,
  }))
  const score = Math.max(0, ...crops.map((crop) => crop.score))
  const same = before.map((corners) => ({
    corners,
    hash: formatHash(hashArtwork(image, toSearchImage(corners, area))),
    score,
  }))
  return [...same, ...crops]
}

function enlarge(view: Rectangle, margin: number, photo: { width: number; height: number }): Rectangle {
  const x = Math.max(0, view.x - margin)
  const y = Math.max(0, view.y - margin)
  return {
    x,
    y,
    width: Math.min(photo.width, view.x + view.width + margin) - x,
    height: Math.min(photo.height, view.y + view.height + margin) - y,
  }
}

const isInside = ({ x, y }: Place, view: Rectangle) =>
  x >= view.x && y >= view.y && x <= view.x + view.width && y <= view.y + view.height
