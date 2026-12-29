import { useState } from 'react'
import type { Cover } from '../../shared/api.ts'
import classes from './CoverArt.module.css'

/** Fills its container with the art of a card, cut out of the picture of the whole card. */
export function CoverArt({ cover }: { cover: Pick<Cover, 'image' | 'colors'> | null }) {
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const image = cover?.image
  if (image && image !== failedImage) {
    return (
      <span className={classes.art}>
        <img src={image} alt="" loading="lazy" onError={() => setFailedImage(image)} />
      </span>
    )
  }
  const [first = 'none', second = first] = (cover?.colors ?? []).map((color) => color.toLowerCase())
  return (
    <span
      className={classes.art}
      data-plain
      style={{ '--from': `var(--mana-${first})`, '--to': `var(--mana-${second})` }}
    />
  )
}
