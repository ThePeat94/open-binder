import { type RefObject, useEffect, useRef, useState } from 'react'
import { createScanner, type FoundCard, type Question } from './scanner.ts'
import { sensesWith } from './senses.ts'
import type { Camera } from './useCamera.ts'
import { takeImage } from './viewfinder.ts'
import { createTracker } from './vision/tracker.ts'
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
const lastCard = createTracker()

/** Looks for cards inside the guide as long as the camera runs. */
export function useCardScanner(
  { video, state }: Camera,
  guide: RefObject<HTMLElement | null>,
  { zoom, isPaused, ...events }: Options,
) {
  const [isFound, setFound] = useState(false)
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
        async look(onlyChanges, misses) {
          if (!video.current || !guide.current) return []
          const { image, guide: area } = await takeImage(video.current, guide.current, latest.current.zoom, misses)
          return vision.look(image, area, onlyChanges)
        },
      },
      {
        onCard: (card, answered) => latest.current.onCard(card, answered),
        onQuestion: (question) => latest.current.onQuestion(question),
        onSight: (name) => setFound(name !== null),
      },
      lastCard,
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
      setFound(false)
    }
  }, [isScanning, video, guide])

  return { isFound, error }
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
