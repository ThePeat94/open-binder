import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'
import type { ArtworkStatus } from '../../../shared/scan/api.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { CameraScreen } from './CameraScreen.tsx'
import { PhotoPage } from './PhotoPage.tsx'
import { prepareTextReader } from './readText.ts'
import { useCamera } from './useCamera.ts'
import { useScanResults } from './useScanResults.ts'

export type Sheet = 'cards' | 'settings' | 'tips'

/** Scans with the camera on the whole screen, or from photos on a normal page when there is no camera. */
export function Scanning({ artworks }: { artworks: ArtworkStatus }) {
  const results = useScanResults()
  const camera = useCamera(results.isReady)
  const { sheet, card } = useSearch({ from: '/scannen' })
  const navigate = useNavigate({ from: '/scannen' })
  const { history } = useRouter()

  /** The same as the back button of the browser, which closes what is open before it leaves the page. */
  const goBack = (fallback: () => void) => (history.canGoBack() ? history.back() : fallback())
  const openSheet = (next: Sheet) =>
    void navigate({ search: { sheet: next, card: '' }, replace: sheet !== '' || card !== '' })
  const closeSheet = () => {
    if (sheet) goBack(() => void navigate({ search: {}, replace: true }))
  }
  const cardPanel = useCardPanel(
    results.rows.map((row) => row.card.id),
    undefined,
    () => goBack(() => void navigate({ search: { sheet, card: '' }, replace: true })),
  )

  useEffect(() => {
    prepareTextReader().catch((error) => console.warn('The text recognition did not start.', error))
  }, [])

  const { state } = camera
  if (state !== 'starting' && state !== 'running') {
    return <PhotoPage problem={state} onRetry={camera.retry} results={results} cardPanel={cardPanel} />
  }
  return (
    <CameraScreen
      camera={camera}
      artworks={artworks}
      results={results}
      cardPanel={cardPanel}
      sheet={sheet || null}
      onOpen={openSheet}
      onCloseSheet={closeSheet}
      onLeave={() => goBack(() => void navigate({ to: '/sammlung' }))}
    />
  )
}
