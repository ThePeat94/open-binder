import { useEffect, useRef, useState } from 'react'
import type { Point, Quad } from '../../../shared/scan/geometry.ts'
import { createCardTracker, createScanner, type ScannerEvents } from './scanner.ts'
import { sensesWith } from './senses.ts'
import type { Camera } from './useCamera.ts'
import { partOnScreen, takeImage } from './viewfinder.ts'
import { startVision } from './vision/vision.ts'

type Options = Pick<ScannerEvents, 'onCard' | 'onRead' | 'onForget' | 'onQuestion'> & {
  isPaused: boolean
}

/** More images per second would only make the phone warm. */
const IMAGE_INTERVAL = 140
const RETRY_AFTER = 2000

/** Outlives the camera, which stops whenever the person looks at something else. */
const tracker = createCardTracker()

/** Looks for cards in everything that the camera shows on the screen. */
export function useCardScanner({ video, state }: Camera, { isPaused, ...events }: Options) {
  /** Corners of the cards that are in view, in pixels of the camera image. */
  const [cards, setCards] = useState<Quad[]>([])
  const [error, setError] = useState<string | null>(null)
  const running = useRef<ReturnType<typeof createScanner> | null>(null)
  const latest = useRef(events)
  latest.current = events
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
          return vision.look(image, partOnScreen(image, screen), wanted)
        },
      },
      {
        onCard: (...card) => latest.current.onCard(...card),
        onRead: (...card) => latest.current.onRead(...card),
        onForget: (id) => latest.current.onForget(id),
        onQuestion: (question) => latest.current.onQuestion(question),
        onSight: setCards,
      },
      tracker,
    )
    running.current = scanner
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
      scanner.stop()
      vision.close()
    }
    void run()
    return () => {
      isActive = false
      running.current = null
      setCards([])
    }
  }, [isScanning, video])

  return { cards, error, scanAgain: (at: Point | null) => running.current?.scanAgain(at) }
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
