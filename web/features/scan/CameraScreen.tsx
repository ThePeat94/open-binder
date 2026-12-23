import { Drawer, UnstyledButton, VisuallyHidden } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import { useRef } from 'react'
import type { ArtworkStatus } from '../../../shared/scan/api.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { useIsWide } from '../../useIsWide.ts'
import type { CardPanelControl } from '../card/useCardPanel.tsx'
import { ScanTipsModal } from '../help/HelpModal.tsx'
import classes from './CameraScreen.module.css'
import { FinishSwitch } from './FinishSwitch.tsx'
import { LatestCard } from './LatestCard.tsx'
import { QuestionBox } from './QuestionBox.tsx'
import { ScanBar } from './ScanBar.tsx'
import type { Sheet } from './Scanning.tsx'
import { SessionList } from './SessionList.tsx'
import type { Camera } from './useCamera.ts'
import { useCardScanner } from './useCardScanner.ts'
import type { ScanResults } from './useScanResults.ts'
import { useWholeScreen } from './useWholeScreen.ts'
import { fitVideo } from './viewfinder.ts'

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

/** The camera fills the screen, everything else floats above it. */
export function CameraScreen({ camera, artworks, results, cardPanel, sheet, onOpen, onCloseSheet, onLeave }: Props) {
  const isWide = useIsWide()
  const guide = useRef<HTMLDivElement>(null)
  useWholeScreen(camera.state === 'running')
  const isListOpen = sheet === 'cards'
  const { isFound, error } = useCardScanner(camera, guide, {
    /** Beside the camera the list does not hide anything. */
    isPaused: results.isReadingPhoto || (sheet !== null && !(isListOpen && isWide)),
    onCard: results.onCard,
    onQuestion: results.onQuestion,
  })

  const { rows, questions, defaults } = results
  const [question] = questions
  const notice =
    error ?? (artworks.state === 'running' ? `Kartenbilder werden noch eingelesen: ${artworks.percent} %` : null)
  const list = cardPanel.panel ?? (
    <SessionList
      rows={rows}
      selectedId={cardPanel.selectedId}
      onOpen={cardPanel.open}
      onChange={results.changeQuantity}
      onChoosePrinting={results.choosePrinting}
      onClear={results.clear}
      onClose={onCloseSheet}
    />
  )

  return (
    <AppFrame aside={isWide && isListOpen ? list : undefined}>
      <section className={classes.screen} aria-label="Kamera">
        <VisuallyHidden component="h1">Scannen</VisuallyHidden>
        <video
          ref={camera.video}
          className={classes.video}
          muted
          playsInline
          onLoadedMetadata={({ currentTarget }) => guide.current && fitVideo(currentTarget, guide.current)}
        />
        <div className={classes.space}>
          <div ref={guide} className={classes.guide} data-found={isFound || undefined} />
        </div>

        <div className={classes.top}>
          <UnstyledButton
            className={classes.close}
            aria-label="Scanner schließen"
            data-leaves-scanner
            onClick={onLeave}
          >
            <IconX size={22} />
          </UnstyledButton>
          <ScanBar light={camera.light} results={results} sheet={sheet} onOpen={onOpen} onCloseSheet={onCloseSheet} />
        </div>

        <div className={classes.bottom}>
          {notice && <p className={classes.notice}>{notice}</p>}
          <FinishSwitch className={classes.finish} value={defaults.finish} onChange={results.changeDefaults} />
          <div className={classes.result} data-question={question !== undefined || undefined}>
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
                hint="Halte eine Karte in den Rahmen. Wird es unscharf, geh etwas weiter weg."
                onUndo={results.undo}
                isUndoing={results.isUndoing}
                onChoosePrinting={results.choosePrinting}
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
          <Drawer.Content aria-label="Gescannte Karten">
            <Drawer.Body>{list}</Drawer.Body>
          </Drawer.Content>
        </Drawer.Root>
      )}
    </AppFrame>
  )
}
