import { Alert, Button, Progress, Stack, Text, Title } from '@mantine/core'
import type { ArtworkStatus } from '../../../shared/scan/api.ts'
import { useImport } from '../../api/queries.ts'
import { formatCount } from '../../format.ts'
import { textOf } from '../../i18n.ts'

type Props = { status: ArtworkStatus; onStart: () => void; onScanNow: () => void }

/** What has to happen once before the first scan. */
export function ScanSetup({ status, onStart, onScanNow }: Props) {
  return (
    <Stack maw={460} mx="auto" py={{ base: 'lg', md: '10vh' }} gap="md">
      {status.needsCardData ? <CardData /> : <CardPictures status={status} onStart={onStart} onScanNow={onScanNow} />}
    </Stack>
  )
}

function CardData() {
  const { status, start } = useImport()
  if (!status) return null
  return (
    <>
      <Title order={2} size="h3">
        Zuerst die Kartendaten laden
      </Title>
      <Text>
        {status.cards === 0
          ? 'Zum Erkennen braucht die App die Liste aller Magic-Karten. Sie kommt von Scryfall.'
          : 'In deinen Kartendaten fehlt noch, welches Bild zu welcher Karte gehört. Ein Update holt das nach. Deine Sammlung bleibt, wie sie ist.'}
      </Text>
      {status.error && <Alert color="red" title={textOf(status.error)} />}
      {status.state === 'running' ? (
        <div>
          <Progress value={status.percent} animated aria-label="Karten werden geladen" />
          <Text mt="xs" size="sm" c="dimmed">
            Karten werden geladen: {status.percent} %
          </Text>
        </div>
      ) : (
        <Button size="md" onClick={start}>
          Kartendaten laden
        </Button>
      )}
    </>
  )
}

function CardPictures({ status, onStart, onScanNow }: Props) {
  const { state, percent, error, artworks, hashed } = status
  const isRunning = state === 'running'
  return (
    <>
      <Title order={2} size="h3">
        Einmal die Kartenbilder einlesen
      </Title>
      <Text>
        Zum Erkennen vergleicht die App dein Kamerabild mit allen {formatCount(artworks)} Kartenbildern. Dafür lädt sie
        jedes Bild einmal von Scryfall und speichert einen kurzen Fingerabdruck davon.
      </Text>
      <Text>Das passiert nur dieses eine Mal. Später kommen nur die Bilder neuer Karten dazu.</Text>
      {error && <Alert color="red" title={textOf(error)} />}
      {isRunning ? (
        <div>
          <Progress value={percent} animated aria-label="Kartenbilder werden eingelesen" />
          <Text mt="xs" size="sm" c="dimmed">
            {formatCount(hashed)} von {formatCount(artworks)} eingelesen. Du kannst die Seite verlassen: Es läuft im
            Hintergrund weiter, auch nach einem Neustart.
          </Text>
        </div>
      ) : (
        <Button size="md" onClick={onStart}>
          {hashed > 0 ? 'Weiter einlesen' : 'Kartenbilder einlesen'}
        </Button>
      )}
      {hashed > 0 && (
        <div>
          <Button size="md" variant="default" fullWidth onClick={onScanNow}>
            Schon mal scannen
          </Button>
          <Text mt="xs" size="sm" c="dimmed">
            Neue Karten kommen zuerst dran. Karten, deren Bild noch fehlt, werden nicht erkannt.
          </Text>
        </div>
      )}
    </>
  )
}
