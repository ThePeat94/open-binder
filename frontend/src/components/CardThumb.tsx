import { useState } from 'react'
import classes from './CardThumb.module.css'

/** A small picture beside the name of the card. Without one there is a blank card, so that all rows look alike. */
export function CardThumb({ src }: { src: string | null | undefined }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || src === failedSrc) return <span className={classes.thumb} />
  return <img className={classes.thumb} src={src} alt="" loading="lazy" onError={() => setFailedSrc(src)} />
}
