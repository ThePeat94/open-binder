import { useQuery } from '@tanstack/react-query'
import { valueQuery } from '../../api/prices.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { formatCards } from '../../format.ts'
import { BackfillOffer } from './BackfillOffer.tsx'
import { Note } from './Note.tsx'
import { PriceCurve } from './PriceCurve.tsx'

type Props = { collection?: number | undefined; height: number }

/** Without a collection it covers all of them. */
export function ValueHistory({ collection, height }: Props) {
  const { data: history, error, refetch } = useQuery(valueQuery(collection))
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />
  if (!history) return <div style={{ height }} />
  const { days, values, unpriced } = history
  return (
    <>
      <PriceCurve
        label="Wertverlauf"
        height={height}
        days={days}
        series={[{ label: 'Wert', color: 'var(--chart-1)', prices: values }]}
      />
      {days.length > 1 && (
        <>
          <Note>
            Die Kurve zeigt, was {collection === undefined ? 'deine heutigen Karten' : 'die heutigen Karten hier'}{' '}
            früher gekostet hätten. Käufe und Verkäufe zeigt sie nicht.
          </Note>
          <BackfillOffer />
        </>
      )}
      {unpriced > 0 && (
        <Note>
          {formatCards(unpriced)} {unpriced === 1 ? 'zählt' : 'zählen'} beim Wert nicht mit, weil Scryfall dafür keinen
          Euro-Preis hat. Bei Etched Foils ist das immer so.
        </Note>
      )}
    </>
  )
}
