import { Button, Text, Title } from '@mantine/core'
import { AppFrame } from '../../components/AppFrame.tsx'
import type { CardPanelControl } from '../card/useCardPanel.tsx'
import { KindPicker } from './KindPicker.tsx'
import { LatestCard } from './LatestCard.tsx'
import classes from './PhotoPage.module.css'
import { QuestionBox } from './QuestionBox.tsx'
import { SessionList } from './SessionList.tsx'
import type { CameraProblem } from './useCamera.ts'
import type { ScanResults } from './useScanResults.ts'

type Props = { problem: CameraProblem; onRetry: () => void; results: ScanResults; cardPanel: CardPanelControl }

const PROBLEM: Record<CameraProblem, { title: string; text: string }> = {
  insecure: {
    title: 'Die Kamera geht nur über eine gesicherte Verbindung',
    text: 'Starte die App auf dem Rechner mit „npm run phone“ und öffne auf dem Handy den Link aus dem QR-Code.',
  },
  denied: {
    title: 'Der Browser darf die Kamera nicht benutzen',
    text: 'Erlaube die Kamera in den Einstellungen für diese Seite, meist über das Symbol neben der Adresse.',
  },
  missing: { title: 'Keine Kamera gefunden', text: 'Schließ eine an oder nimm die App auf dem Handy.' },
  failed: {
    title: 'Die Kamera antwortet nicht',
    text: 'Vielleicht benutzt sie gerade eine andere App. Schließ sie und versuch es noch einmal.',
  },
}

/** Without a camera cards can still be scanned from photos. */
export function PhotoPage({ problem, onRetry, results, cardPanel }: Props) {
  const { rows, questions, kind } = results
  const [question] = questions
  const [latest] = rows
  const { title, text } = PROBLEM[problem]
  return (
    <AppFrame header={<KindPicker values={kind} onChange={results.changeKind} />} aside={cardPanel.panel}>
      <div className={classes.page}>
        <section className={classes.problem} aria-label="Kamera">
          <Title order={2} size="h4">
            {title}
          </Title>
          <Text>{text}</Text>
          <Text>Du kannst stattdessen eine Karte fotografieren und das Foto auswählen.</Text>
          <div className={classes.buttons}>
            <Button h={40} loading={results.isReadingPhoto} onClick={results.choosePhoto}>
              Foto auswählen
            </Button>
            {problem !== 'insecure' && (
              <Button h={40} variant="default" onClick={onRetry}>
                Kamera noch einmal versuchen
              </Button>
            )}
          </div>
        </section>
        {question && (
          <div className={classes.question}>
            <QuestionBox
              key={question.id}
              question={question}
              count={questions.length}
              onAnswer={(candidate) => results.answer(question, candidate)}
              onDismiss={() => results.close(question)}
            />
          </div>
        )}
        <LatestCard
          row={latest}
          onUndo={results.undo}
          isUndoing={results.isUndoing}
          onChoosePrinting={results.choosePrinting}
        />
        {rows.length > 0 && (
          <SessionList
            rows={rows}
            selectedId={cardPanel.selectedId}
            onOpen={cardPanel.open}
            onChange={results.changeQuantity}
            onChoosePrinting={results.choosePrinting}
            onAddTo={results.addTo}
            isAdding={results.isAdding}
            onClear={results.clear}
          />
        )}
      </div>
    </AppFrame>
  )
}
