import { Alert, Box, Button, Progress } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import { useBackfill } from '../../api/prices.ts'
import { formatPercent } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import { t } from './messages.ts'
import { Note } from './Note.tsx'

/** A few missing days are normal: the app does not run every day, and MTGJSON can lack some as well. */
const WORTH_A_DOWNLOAD = 14

export function BackfillOffer() {
  const { status, start } = useBackfill()
  if (!status) return null
  if (status.state === 'running') {
    return (
      <Box mt="md">
        <Progress value={status.percent} animated aria-label={t.loadingPrices} />
        <Note>{t.pricesLoading(formatPercent(status.percent))}</Note>
      </Box>
    )
  }
  if (status.missingDays < WORTH_A_DOWNLOAD) return null
  return (
    <Box mt="md">
      {status.error && <Alert color="red" title={textOf(status.error)} mb="sm" />}
      <Button h={{ base: 40, sm: 36 }} variant="default" leftSection={<IconDownload size={16} />} onClick={start}>
        {t.loadPrices}
      </Button>
      <Note>{t.loadPricesHint}</Note>
    </Box>
  )
}
