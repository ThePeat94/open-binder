import { type CSSProperties, type RefObject, type SyntheticEvent, useState } from 'react'
import type { Quad } from '../../../shared/scan/geometry.ts'
import classes from './Viewfinder.module.css'

type Props = {
  video: RefObject<HTMLVideoElement | null>
  zoom: number
  /** Corners of the found cards, in pixels of the camera image. */
  cards: Quad[]
}

/** The camera image. It covers the whole view at zoom 1, and every card that was found has an outline. */
export function Viewfinder({ video, zoom, cards }: Props) {
  const [size, setSize] = useState({ width: 1, height: 1 })
  const measure = ({ currentTarget: { videoWidth, videoHeight } }: SyntheticEvent<HTMLVideoElement>) => {
    if (videoWidth && videoHeight) setSize({ width: videoWidth, height: videoHeight })
  }
  return (
    <div className={classes.view} style={{ '--ratio': size.width / size.height, '--zoom': zoom } as CSSProperties}>
      <video ref={video} className={classes.image} muted playsInline onLoadedMetadata={measure} onResize={measure} />
      <svg className={classes.image} viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
        {cards.map((corners) => {
          const points = corners.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
          return (
            <g key={points}>
              <polygon className={classes.shade} points={points} />
              <polygon className={classes.outline} points={points} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
