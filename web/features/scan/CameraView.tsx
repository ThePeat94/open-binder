import { Button, Text } from '@mantine/core'
import { useEffect, useRef, useState } from 'react'
import classes from './CameraView.module.css'
import { createScanner, type FoundCard, type Question } from './scanner.ts'
import { sensesWith } from './senses.ts'
import { type CameraState, useCamera } from './useCamera.ts'
import { takeImage, zoomFor } from './viewfinder.ts'
import { createTracker } from './vision/tracker.ts'
import { startVision } from './vision/vision.ts'

type Props = {
  isWanted: boolean
  onCard: (card: FoundCard, answered: Question | null) => void
  onQuestion: (question: Question) => void
}

/** More images per second would only make the phone warm. */
const IMAGE_INTERVAL = 140
const RETRY_AFTER = 2000

/** Outlives the camera, which stops whenever the person looks at something else. */
const lastCard = createTracker()

const PROBLEM: Record<Exclude<CameraState, 'starting' | 'running'>, { title: string; text: string }> = {
  insecure: {
    title: 'Die Kamera geht nur über eine gesicherte Verbindung',
    text: 'Starte die App auf dem Rechner mit „npm run phone“ und öffne auf dem Handy den Link aus dem QR-Code.',
  },
  denied: {
    title: 'Der Browser darf die Kamera nicht benutzen',
    text: 'Erlaube die Kamera in den Einstellungen für diese Seite, meist über das Symbol neben der Adresse.',
  },
  missing: { title: 'Keine Kamera gefunden', text: 'Du kannst stattdessen ein Foto auswählen.' },
  failed: {
    title: 'Die Kamera antwortet nicht',
    text: 'Vielleicht benutzt sie gerade eine andere App. Schließ sie und versuch es noch einmal.',
  },
}

export function CameraView({ isWanted, onCard, onQuestion }: Props) {
  const { video, state, retry } = useCamera(isWanted)
  const guide = useRef<HTMLDivElement>(null)
  const [sight, setSight] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef({ onCard, onQuestion })
  latest.current = { onCard, onQuestion }

  useEffect(() => {
    if (state !== 'running') return
    let isActive = true
    const vision = startVision()
    const scanner = createScanner(
      {
        ...sensesWith(vision),
        async look(onlyChanges, misses) {
          if (!video.current || !guide.current) return []
          const { image, guide: area } = await takeImage(video.current, guide.current, misses)
          return vision.look(image, area, onlyChanges)
        },
      },
      {
        onCard: (card, answered) => latest.current.onCard(card, answered),
        onQuestion: (question) => latest.current.onQuestion(question),
        onSight: setSight,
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
      setSight(null)
    }
  }, [state, video])

  const problem = state === 'starting' || state === 'running' ? null : PROBLEM[state]
  return (
    <section className={classes.view} aria-label="Kamera">
      <video
        ref={video}
        className={classes.video}
        muted
        playsInline
        hidden={problem !== null}
        onLoadedMetadata={({ currentTarget }) => {
          currentTarget.style.scale = String(zoomFor(currentTarget))
        }}
      />
      {problem ? (
        <div className={classes.problem}>
          <Text fw={700}>{problem.title}</Text>
          <Text size="sm">{problem.text}</Text>
          {state !== 'insecure' && (
            <Button h={40} variant="default" onClick={retry}>
              Noch einmal versuchen
            </Button>
          )}
        </div>
      ) : (
        <>
          <div ref={guide} className={classes.guide} data-found={sight !== null || undefined} />
          <span className={classes.hint}>{error ?? sight ?? 'Karte in den Rahmen halten'}</span>
        </>
      )}
    </section>
  )
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
