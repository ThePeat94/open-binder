import { Tooltip, UnstyledButton } from '@mantine/core'
import type { ImportStatus } from '../../shared/api.ts'
import { formatCount, formatDate, formatPercent } from '../format.ts'
import { textOf } from '../i18n.ts'
import { t } from './messages.ts'
import classes from './StatusBar.module.css'

type Props = { status: ImportStatus | undefined; onUpdate: () => void }

export function StatusBar({ status, onUpdate }: Props) {
  return (
    <div className={classes.bar}>
      {status && status.cards > 0 && (
        <>
          <span>{t.printings(formatCount(status.cards))}</span>
          {status.dataFrom && <span>{t.pricesFrom(formatDate(status.dataFrom))}</span>}
          {status.state === 'running' ? (
            <span>{t.updating(formatPercent(status.percent))}</span>
          ) : (
            <UnstyledButton className={classes.action} onClick={onUpdate}>
              {t.update}
            </UnstyledButton>
          )}
          {status.error && <span className={classes.error}>{textOf(status.error)}</span>}
        </>
      )}
      <Tooltip multiline events={{ hover: true, focus: true, touch: true }} w={320} label={t.legal}>
        <span className={classes.legal}>{t.source}</span>
      </Tooltip>
    </div>
  )
}
