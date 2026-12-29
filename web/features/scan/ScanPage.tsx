import { useSessionStorage } from '@mantine/hooks'
import { useArtworks } from '../../api/scan.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { t } from './messages.ts'
import { Scanning } from './Scanning.tsx'
import { ScanSetup } from './ScanSetup.tsx'

/** A few pictures can always be missing, because Scryfall does not have them yet. */
const ENOUGH_PERCENT = 95

export function ScanPage() {
  const artworks = useArtworks()
  const [startsEarly, setStartsEarly] = useSessionStorage({
    key: 'scan-early',
    defaultValue: false,
    getInitialValueInEffect: false,
  })
  const { status } = artworks
  if (!status)
    return (
      <AppFrame title={t.scan} header={<PageTitle>{t.scan}</PageTitle>}>
        {null}
      </AppFrame>
    )

  const isReady = !status.needsCardData && (status.percent >= ENOUGH_PERCENT || (startsEarly && status.hashed > 0))
  if (isReady) return <Scanning artworks={status} />
  return (
    <AppFrame title={t.scan} header={<PageTitle>{t.scan}</PageTitle>}>
      <ScanSetup status={status} onStart={artworks.start} onScanNow={() => setStartsEarly(true)} />
    </AppFrame>
  )
}
