import sharp from 'sharp'
import type { Photo } from '../../src/features/scan/vision/search.ts'
import { brightnessOf, type Pixels } from '../../src/shared/scan/hash.ts'

/** Does what the browser does with the camera image, so that the search of the app can look at a computer-made photo. */
export function openPhoto(photo: Pixels): Photo {
  return {
    width: photo.width,
    height: photo.height,
    async cut(area, width, height) {
      const scale = { x: width / area.width, y: height / area.height }
      const left = Math.max(0, Math.round(area.x))
      const top = Math.max(0, Math.round(area.y))
      const right = Math.min(photo.width, Math.round(area.x + area.width))
      const bottom = Math.min(photo.height, Math.round(area.y + area.height))
      const before = { x: Math.round((left - area.x) * scale.x), y: Math.round((top - area.y) * scale.y) }
      const inside = {
        width: Math.min(width - before.x, Math.round((right - left) * scale.x)),
        height: Math.min(height - before.y, Math.round((bottom - top) * scale.y)),
      }
      const data = await sharp(photo.data, { raw: { width: photo.width, height: photo.height, channels: 4 } })
        .extract({ left, top, width: right - left, height: bottom - top })
        .resize(inside.width, inside.height, { fit: 'fill' })
        .extend({
          left: before.x,
          top: before.y,
          right: width - before.x - inside.width,
          bottom: height - before.y - inside.height,
          background: 'black',
        })
        .raw()
        .toBuffer()
      return brightnessOf({ data, width, height })
    },
  }
}
