import { useState } from 'react'
import type { Cover } from '../../shared/api.ts'
import classes from './CoverArt.module.css'

/** Fills its container with the art of a card, cut out of the picture of the whole card, or with blank cards in its colors. */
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
    >
      <svg viewBox="4 5 24 22" fill="none" stroke="currentColor" strokeWidth={0.7} aria-hidden="true">
        <rect x="6" y="8" width="12" height="17" rx="2" transform="rotate(-12 12 16)" />
        <rect x="10" y="7" width="12" height="17" rx="2" />
        <rect x="14" y="8" width="12" height="17" rx="2" transform="rotate(12 20 16)" />
      </svg>
    </span>
  )
}
