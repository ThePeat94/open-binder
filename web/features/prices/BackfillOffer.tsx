import { Alert, Box, Button, Progress } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import { useBackfill } from '../../api/prices.ts'
import { textOf } from '../../i18n.ts'
import { Note } from './Note.tsx'

/** A few missing days are normal: the app does not run every day, and MTGJSON can lack some as well. */
const WORTH_A_DOWNLOAD = 14

export function BackfillOffer() {
  const { status, start } = useBackfill()
  if (!status) return null
  if (status.state === 'running') {
    return (
      <Box mt="md">
        <Progress value={status.percent} animated aria-label="Preise werden geladen" />
        <Note>Preise werden geladen: {status.percent} %. Du kannst die App so lange weiter benutzen.</Note>
      </Box>
    )
  }
  if (status.missingDays < WORTH_A_DOWNLOAD) return null
  return (
    <Box mt="md">
      {status.error && <Alert color="red" title={textOf(status.error)} mb="sm" />}
      <Button h={{ base: 40, sm: 36 }} variant="default" leftSection={<IconDownload size={16} />} onClick={start}>
        Preise der letzten 90 Tage laden
      </Button>
      <Note>
        Optional: Cardmarket-Preise von MTGJSON, einmalig rund 150 MB. Ohne sie wächst der Preisverlauf Tag für Tag von
        selbst.
      </Note>
    </Box>
  )
}
