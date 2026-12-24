import { Alert, Button, Progress, Stack, Text, Title } from '@mantine/core'
import type { ImportStatus } from '../../../shared/api.ts'
import { formatPercent } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import { t } from './messages.ts'

export function ImportScreen({ status, onStart }: { status: ImportStatus; onStart: () => void }) {
  const running = status.state === 'running'
  return (
    <Stack maw={440} mx="auto" py="15vh" gap="md">
      <Title order={1} size="h2">
        {t.noCards}
      </Title>
      <Text>{t.whatHappens}</Text>
      {status.error && <Alert color="red" title={textOf(status.error)} />}
      {running ? (
        <div>
          <Progress value={status.percent} animated aria-label={t.loading} />
          <Text mt="xs" size="sm" c="dimmed">
            {t.loadingPercent(formatPercent(status.percent))}
          </Text>
        </div>
      ) : (
        <Button size="md" onClick={onStart}>
          {t.loadAll}
        </Button>
      )}
    </Stack>
  )
}
