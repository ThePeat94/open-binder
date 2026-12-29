import { useEffect, useRef, useState } from 'react'
import type { Quad } from '../../../shared/scan/geometry.ts'
import { createCardTracker, createScanner, type FoundCard, type Question } from './scanner.ts'
import { sensesWith } from './senses.ts'
import type { Camera } from './useCamera.ts'
import { partOnScreen, takeImage } from './viewfinder.ts'
import { startVision } from './vision/vision.ts'

type Options = {
  zoom: number
  isPaused: boolean
  onCard: (card: FoundCard, answered: Question | null) => void
  onQuestion: (question: Question) => void
}

/** More images per second would only make the phone warm. */
const IMAGE_INTERVAL = 140
const RETRY_AFTER = 2000

/** Outlives the camera, which stops whenever the person looks at something else. */
const tracker = createCardTracker()

/** Looks for cards in everything that the camera shows on the screen. */
export function useCardScanner({ video, state }: Camera, { zoom, isPaused, ...events }: Options) {
  /** Corners of the cards that are in view, in pixels of the camera image. */
  const [cards, setCards] = useState<Quad[]>([])
  const [error, setError] = useState<string | null>(null)
  const latest = useRef({ ...events, zoom })
  latest.current = { ...events, zoom }
  const isScanning = state === 'running' && !isPaused

  useEffect(() => {
    if (!isScanning) return
    let isActive = true
    const vision = startVision()
    const scanner = createScanner(
      {
        ...sensesWith(vision),
        async look(wanted) {
          const { current: camera } = video
          if (!camera?.parentElement) return null
          const image = await takeImage(camera)
          const screen = camera.parentElement.getBoundingClientRect()
          return vision.look(image, partOnScreen(image, screen, latest.current.zoom), wanted)
        },
      },
      {
        onCard: (card, answered) => latest.current.onCard(card, answered),
        onQuestion: (question) => latest.current.onQuestion(question),
        onSight: setCards,
      },
      tracker,
    )
    const run = async () => {
      while (isActive) {
        const start = performance.now()
        try {
          await scanner.step(start)
          setError(null)
        } catch (cause) {
          if (isActive) setError((cause as Error).message)
          await wait(RETRY_AFTER)
        }
        await wait(Math.max(20, IMAGE_INTERVAL - (performance.now() - start)))
      }
      scanner.finish()
      vision.close()
    }
    void run()
    return () => {
      isActive = false
      setCards([])
    }
  }, [isScanning, video])

  return { cards, error }
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
