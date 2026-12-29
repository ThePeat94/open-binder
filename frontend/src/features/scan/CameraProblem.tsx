import { Button, Text, Title, VisuallyHidden } from '@mantine/core'
import { IconCameraOff } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { AppFrame } from '../../components/AppFrame.tsx'
import type { CardPanelControl } from '../card/useCardPanel.tsx'
import classes from './CameraProblem.module.css'
import { t } from './messages.ts'
import { SessionList } from './SessionList.tsx'
import type { CameraProblem as Problem } from './useCamera.ts'
import type { ScanResults } from './useScanResults.ts'

type Props = { problem: Problem; onRetry: () => void; results: ScanResults; cardPanel: CardPanelControl }

/** Says what to do about it. What was scanned before can still be added to a collection. */
export function CameraProblem({ problem, onRetry, results, cardPanel }: Props) {
  const { rows } = results
  const { title, text } = t.problems[problem]
  return (
    <AppFrame title={t.scan} aside={cardPanel.panel}>
      <VisuallyHidden component="h1">{t.scan}</VisuallyHidden>
      <div className={classes.page}>
        <section className={classes.problem} aria-label={t.camera}>
          <IconCameraOff size={44} stroke={1.4} aria-hidden />
          <Title order={2} size="h3">
            {title}
          </Title>
          <Text>{text}</Text>
          <div className={classes.buttons}>
            {problem !== 'insecure' && (
              <Button h={40} onClick={onRetry}>
                {t.retryCamera}
              </Button>
            )}
            <Button h={40} variant="default" component={Link} to="/cards">
              {t.findInstead}
            </Button>
          </div>
        </section>
        {rows.length > 0 && (
          <SessionList
            rows={rows}
            selectedId={cardPanel.selectedId}
            onOpen={cardPanel.open}
            onChange={results.changeQuantity}
            onChoosePrinting={results.choosePrinting}
            languagesFor={results.languagesFor}
            onChangeKind={results.changeCopies}
            onAddTo={results.addTo}
            isAdding={results.isAdding}
            onDiscard={results.discard}
          />
        )}
      </div>
    </AppFrame>
  )
}
