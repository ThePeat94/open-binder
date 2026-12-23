import { Alert, Button, Progress, Stack, Text, Title } from '@mantine/core'
import type { ImportStatus } from '../../../shared/api.ts'

export function ImportScreen({ status, onStart }: { status: ImportStatus; onStart: () => void }) {
  const running = status.state === 'running'
  return (
    <Stack maw={440} mx="auto" py="15vh" gap="md">
      <Title order={1} size="h2">
        Die Kartendatenbank ist noch leer
      </Title>
      <Text>
        Lade einmal alle Magic-Karten von Scryfall herunter. Danach läuft die Suche auf deinem Rechner, nur die
        Kartenbilder kommen weiter aus dem Internet.
      </Text>
      {status.error && <Alert color="red" title={status.error} />}
      {running ? (
        <div>
          <Progress value={status.percent} animated aria-label="Karten werden geladen" />
          <Text mt="xs" size="sm" c="dimmed">
            Karten werden geladen: {status.percent} %
          </Text>
        </div>
      ) : (
        <Button size="md" onClick={onStart}>
          Alle Karten laden
        </Button>
      )}
    </Stack>
  )
}
