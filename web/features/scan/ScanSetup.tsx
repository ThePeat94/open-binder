import { Alert, Button, Progress, Stack, Text, Title } from '@mantine/core'
import type { ArtworkStatus } from '../../../shared/scan/api.ts'
import { useImport } from '../../api/queries.ts'
import { formatCount, formatPercent } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import { t } from './messages.ts'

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
        {t.cardDataFirst}
      </Title>
      <Text>{status.cards === 0 ? t.whyCardData : t.whyUpdate}</Text>
      {status.error && <Alert color="red" title={textOf(status.error)} />}
      {status.state === 'running' ? (
        <div>
          <Progress value={status.percent} animated aria-label={t.loadingCards} />
          <Text mt="xs" size="sm" c="dimmed">
            {t.cardsLoading(formatPercent(status.percent))}
          </Text>
        </div>
      ) : (
        <Button size="md" onClick={start}>
          {t.loadCardData}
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
        {t.readPicturesOnce}
      </Title>
      <Text>{t.whyPictures(formatCount(artworks))}</Text>
      <Text>{t.onlyOnce}</Text>
      {error && <Alert color="red" title={textOf(error)} />}
      {isRunning ? (
        <div>
          <Progress value={percent} animated aria-label={t.readingPictures} />
          <Text mt="xs" size="sm" c="dimmed">
            {t.picturesRead(formatCount(hashed), formatCount(artworks))}
          </Text>
        </div>
      ) : (
        <Button size="md" onClick={onStart}>
          {hashed > 0 ? t.continueReading : t.readPictures}
        </Button>
      )}
      {hashed > 0 && (
        <div>
          <Button size="md" variant="default" fullWidth onClick={onScanNow}>
            {t.scanNow}
          </Button>
          <Text mt="xs" size="sm" c="dimmed">
            {t.scanNowHint}
          </Text>
        </div>
      )}
    </>
  )
}
