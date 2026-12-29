import { Alert, Button, Progress } from '@mantine/core'
import { useImport } from '../../api/job.ts'
import { Intro } from '../../components/Intro.tsx'
import { formatPercent } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import classes from './ImportScreen.module.css'
import { t } from './messages.ts'

/** What pages show instead of their content as long as there are no cards. */
export function ImportScreen() {
  const { status, start } = useImport()
  return (
    <div className={classes.page}>
      <Intro title={t.welcome}>
        <p>{t.whatHappens}</p>
        {status?.state === 'running' ? (
          <div className={classes.progress}>
            <Progress value={status.percent} color="#f6f8f6" bg="rgb(0 0 0 / 34%)" animated aria-label={t.loading} />
            <p>{t.loadingPercent(formatPercent(status.percent))}</p>
          </div>
        ) : (
          <Button size="md" onClick={start}>
            {t.loadAll}
          </Button>
        )}
      </Intro>
      {status?.error && <Alert color="red" title={textOf(status.error)} />}
    </div>
  )
}
