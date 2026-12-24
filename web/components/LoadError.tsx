import { Button, Text } from '@mantine/core'
import { describeError } from '../api/request.ts'
import { t } from './messages.ts'

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <>
      <Text mb="sm">{describeError(error)}</Text>
      <Button variant="default" onClick={onRetry}>
        {t.tryAgain}
      </Button>
    </>
  )
}
