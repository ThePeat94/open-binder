import { Drawer, UnstyledButton, VisuallyHidden } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import type { ArtworkStatus } from '../../../shared/scan/api.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { formatPercent } from '../../format.ts'
import { useIsWide } from '../../useIsWide.ts'
import type { CardPanelControl } from '../card/useCardPanel.tsx'
import { ScanTipsModal } from '../help/HelpModal.tsx'
import classes from './CameraScreen.module.css'
import { FinishSwitch } from './FinishSwitch.tsx'
import { LatestCard } from './LatestCard.tsx'
import { t } from './messages.ts'
import { QuestionBox } from './QuestionBox.tsx'
import { ScanBar } from './ScanBar.tsx'
import type { Sheet } from './Scanning.tsx'
import { SessionList } from './SessionList.tsx'
import type { Camera } from './useCamera.ts'
import { useCardScanner } from './useCardScanner.ts'
import type { ScanResults } from './useScanResults.ts'
import { useWholeScreen } from './useWholeScreen.ts'
import { Viewfinder } from './Viewfinder.tsx'
import { ZoomControl } from './ZoomControl.tsx'
import { useZoom } from './zoom.ts'

type Props = {
  camera: Camera
  artworks: ArtworkStatus
  results: ScanResults
  cardPanel: CardPanelControl
  sheet: Sheet | null
  onOpen: (sheet: Sheet) => void
  onCloseSheet: () => void
  onLeave: () => void
}

const HINT_VISIBLE_FOR = 4000

/** The camera fills the screen, everything else floats above it. */
export function CameraScreen({ camera, artworks, results, cardPanel, sheet, onOpen, onCloseSheet, onLeave }: Props) {
  const isWide = useIsWide()
  const zoom = useZoom()
  useWholeScreen(camera.state === 'running')

  const isListOpen = sheet === 'cards'
  const { cards, error } = useCardScanner(camera, {
    zoom: zoom.value,
    /** Beside the camera the list does not hide anything. */
    isPaused: sheet !== null && !(isListOpen && isWide),
    onCard: results.onCard,
    onRead: results.onRead,
    onQuestion: results.onQuestion,
  })

  const { rows, questions, kind } = results
  const [question] = questions
  const isEmpty = !question && !rows.length
  const isBeginning = useIsBeginning(camera.state === 'running')
  const progress = artworks.state === 'running' ? t.stillReading(formatPercent(artworks.percent)) : null
  const notice = error ?? progress ?? (isBeginning && isEmpty ? t.hint : null)
  const addTo = (collection: Collection) => {
    results.addTo(collection)
    if (!isWide) onCloseSheet()
  }
  const list = cardPanel.panel ?? (
    <SessionList
      rows={rows}
      selectedId={cardPanel.selectedId}
      onOpen={cardPanel.open}
      onChange={results.changeQuantity}
      onChoosePrinting={results.choosePrinting}
      onAddTo={addTo}
      isAdding={results.isAdding}
      onDiscard={results.discard}
      onClose={onCloseSheet}
    />
  )

  return (
    <AppFrame title={t.scan} isFullScreen aside={isWide && isListOpen ? list : undefined}>
      <section className={classes.screen} aria-label={t.camera} {...zoom.pinch}>
        <VisuallyHidden component="h1">{t.scan}</VisuallyHidden>
        <Viewfinder video={camera.video} zoom={zoom.value} cards={cards} />

        <div className={classes.top}>
          <UnstyledButton className={classes.close} aria-label={t.closeScanner} data-leaves-scanner onClick={onLeave}>
            <IconX size={22} />
          </UnstyledButton>
          <ScanBar light={camera.light} results={results} sheet={sheet} onOpen={onOpen} onCloseSheet={onCloseSheet} />
        </div>

        <div className={classes.bottom}>
          {notice && <p className={classes.notice}>{notice}</p>}
          <div className={classes.controls}>
            <FinishSwitch className={classes.finish} value={kind.finish} onChange={results.changeKind} />
            <ZoomControl zoom={zoom} />
          </div>
          <div
            className={classes.result}
            data-question={question !== undefined || undefined}
            data-empty={isEmpty || undefined}
          >
            {question ? (
              <QuestionBox
                key={question.id}
                question={question}
                count={questions.length}
                onAnswer={(candidate) => results.answer(question, candidate)}
                onDismiss={() => results.close(question)}
              />
            ) : (
              <LatestCard row={rows[0]} onUndo={results.undo} onChoosePrinting={results.choosePrinting} />
            )}
          </div>
        </div>
      </section>

      <ScanTipsModal opened={sheet === 'tips'} onClose={onCloseSheet} />
      {!isWide && (
        <Drawer.Root
          opened={isListOpen}
          onClose={onCloseSheet}
          position="bottom"
          size="min(80dvh, 680px)"
          classNames={{ content: classes.sheet }}
        >
          <Drawer.Overlay />
          <Drawer.Content aria-label={t.scannedCards}>
            <Drawer.Body>{list}</Drawer.Body>
          </Drawer.Content>
        </Drawer.Root>
      )}
    </AppFrame>
  )
}

function useIsBeginning(isRunning: boolean): boolean {
  const [isOver, setIsOver] = useState(false)
  useEffect(() => {
    if (!isRunning) return
    const timer = setTimeout(() => setIsOver(true), HINT_VISIBLE_FOR)
    return () => clearTimeout(timer)
  }, [isRunning])
  return isRunning && !isOver
}
