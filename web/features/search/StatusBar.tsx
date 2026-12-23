import { Kbd, Tooltip, UnstyledButton, useMantineColorScheme } from '@mantine/core'
import type { ImportStatus } from '../../../shared/api.ts'
import { formatCount, formatDate } from '../../format.ts'
import classes from './StatusBar.module.css'

type Props = { status: ImportStatus | undefined; onUpdate: () => void; onHelp: () => void }

export function StatusBar({ status, onUpdate, onHelp }: Props) {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme()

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
          {status.error && <span className={classes.error}>{status.error}</span>}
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
      <UnstyledButton className={classes.action} onClick={onHelp}>
        Hilfe <Kbd visibleFrom="md">?</Kbd>
      </UnstyledButton>
      <UnstyledButton hiddenFrom="md" className={classes.action} onClick={toggleColorScheme}>
        {colorScheme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
      </UnstyledButton>
    </div>
  )
}
