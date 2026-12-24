import { Tooltip, UnstyledButton } from '@mantine/core'
import type { ImportStatus } from '../../shared/api.ts'
import { formatCount, formatDate } from '../format.ts'
import { textOf } from '../i18n.ts'
import classes from './StatusBar.module.css'

type Props = { status: ImportStatus | undefined; onUpdate: () => void }

export function StatusBar({ status, onUpdate }: Props) {
  return (
    <div className={classes.bar}>
      {status && status.cards > 0 && (
        <>
          <span>{formatCount(status.cards)} Drucke</span>
          {status.dataFrom && <span>Preise vom {formatDate(status.dataFrom)}</span>}
          {status.state === 'running' ? (
            <span>Wird aktualisiert: {status.percent} %</span>
          ) : (
            <UnstyledButton className={classes.action} onClick={onUpdate}>
              Aktualisieren
            </UnstyledButton>
          )}
          {status.error && <span className={classes.error}>{textOf(status.error)}</span>}
        </>
      )}
      <Tooltip
        multiline
        events={{ hover: true, focus: true, touch: true }}
        w={320}
        label="Kartendaten und Bilder: Scryfall. Inoffizieller Fan-Inhalt nach der Fan Content Policy, nicht von Wizards of the Coast genehmigt oder unterstützt. Teile der Materialien sind Eigentum von Wizards of the Coast. © Wizards of the Coast LLC."
      >
        <span className={classes.legal}>Daten: Scryfall</span>
      </Tooltip>
    </div>
  )
}
