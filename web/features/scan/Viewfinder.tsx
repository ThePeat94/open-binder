import { type CSSProperties, type MouseEvent, type RefObject, type SyntheticEvent, useRef, useState } from 'react'
import type { Point, Quad } from '../../../shared/scan/geometry.ts'
import { t } from './messages.ts'
import classes from './Viewfinder.module.css'

type Props = {
  video: RefObject<HTMLVideoElement | null>
  /** Corners of the found cards, in pixels of the camera image. */
  cards: Quad[]
  /** `at` is in pixels of the camera image, null when it comes from the keyboard. */
  onTap: (at: Point | null) => void
}

/** The camera image. It covers the whole view, and every card that was found has an outline. */
export function Viewfinder({ video, cards, onTap }: Props) {
  const drawing = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const measure = ({ currentTarget: { videoWidth, videoHeight } }: SyntheticEvent<HTMLVideoElement>) => {
    if (videoWidth && videoHeight) setSize({ width: videoWidth, height: videoHeight })
  }
  const tap = ({ detail, clientX, clientY }: MouseEvent) => {
    const toImage = drawing.current?.getScreenCTM()?.inverse()
    onTap(detail && toImage ? new DOMPoint(clientX, clientY).matrixTransform(toImage) : null)
  }
  return (
    <div className={classes.view} style={{ '--ratio': size.width / size.height } as CSSProperties}>
      <video ref={video} className={classes.image} muted playsInline onLoadedMetadata={measure} onResize={measure} />
      <svg ref={drawing} className={classes.image} viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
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
      <button type="button" className={classes.tap} aria-label={t.scanAgain} onClick={tap} />
    </div>
  )
}
