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
import { CardsBefore } from './CardsBefore.tsx'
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
const LOOKS_AGAIN_FOR = 2500
const SMALL_BARS = 2

/** The camera fills the screen, everything else floats above it. */
export function CameraScreen({ camera, artworks, results, cardPanel, sheet, onOpen, onCloseSheet, onLeave }: Props) {
  const isWide = useIsWide()
  useWholeScreen(camera.state === 'running')

  const isListOpen = sheet === 'cards'
  const [looksAgain, setLooksAgain] = useState(false)
  useEffect(() => {
    if (!looksAgain) return
    const timer = setTimeout(() => setLooksAgain(false), LOOKS_AGAIN_FOR)
    return () => clearTimeout(timer)
  }, [looksAgain])
  const { cards, error, scanAgain } = useCardScanner(camera, {
    /** Beside the camera the list does not hide anything. */
    isPaused: sheet !== null && !(isListOpen && isWide),
    onCard(...card) {
      setLooksAgain(false)
      results.onCard(...card)
    },
    onRead: results.onRead,
    onForget: results.onForget,
    onQuestion(question) {
      setLooksAgain(false)
      results.onQuestion(question)
    },
  })

  const { rows, questions } = results
  const [question] = questions
  const isEmpty = !question && !rows.length
  const isBeginning = useIsBeginning(camera.state === 'running')
  const progress = artworks.state === 'running' ? t.stillReading(formatPercent(artworks.percent)) : null
  const notice = error ?? (looksAgain ? t.scanningAgain : progress) ?? (isBeginning && isEmpty ? t.hint : null)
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
      languagesFor={results.languagesFor}
      onChangeKind={results.changeCopies}
      onAddTo={addTo}
      isAdding={results.isAdding}
      onDiscard={results.discard}
      onClose={onCloseSheet}
    />
  )

  return (
    <AppFrame title={t.scan} isFullScreen aside={isWide && isListOpen ? list : undefined}>
      <section className={classes.screen} aria-label={t.camera}>
        <VisuallyHidden component="h1">{t.scan}</VisuallyHidden>
        <Viewfinder
          video={camera.video}
          cards={cards}
          onTap={(at) => {
            setLooksAgain(true)
            scanAgain(at)
          }}
        />

        <div className={classes.top}>
          <UnstyledButton className={classes.close} aria-label={t.closeScanner} data-leaves-scanner onClick={onLeave}>
            <IconX size={22} />
          </UnstyledButton>
          <ScanBar light={camera.light} results={results} sheet={sheet} onOpen={onOpen} onCloseSheet={onCloseSheet} />
        </div>

        <div className={classes.bottom}>
          {notice && <p className={classes.notice}>{notice}</p>}
          <CardsBefore
            rows={question ? rows.slice(0, SMALL_BARS) : rows.slice(1, 1 + SMALL_BARS)}
            languagesFor={results.languagesFor}
            onChangeKind={(row, change) => results.changeCopies(row, change)}
            meant={results.meant}
          />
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
              <LatestCard
                row={rows[0]}
                languagesFor={results.languagesFor}
                onUndo={results.undo}
                onChoosePrinting={results.choosePrinting}
                onChangeKind={(row, change) => results.changeCopies(row, change)}
                meant={results.meant}
              />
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
