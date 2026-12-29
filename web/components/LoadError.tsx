import { Button } from '@mantine/core'
import { describeError } from '../api/request.ts'
import classes from './LoadError.module.css'
import { t } from './messages.ts'

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className={classes.error} role="alert">
      <p>{describeError(error)}</p>
      <Button variant="default" onClick={onRetry}>
        {t.tryAgain}
      </Button>
    </div>
  )
}
