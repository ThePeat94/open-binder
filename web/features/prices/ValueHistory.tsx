import { useQuery } from '@tanstack/react-query'
import { valueQuery } from '../../api/prices.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { formatCards } from '../../format.ts'
import { BackfillOffer } from './BackfillOffer.tsx'
import { t } from './messages.ts'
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
        label={t.valueOverTime}
        height={height}
        days={days}
        series={[{ label: t.value, color: 'var(--chart-1)', prices: values }]}
      />
      {days.length > 1 && (
        <>
          <Note>{collection === undefined ? t.curveOfAll : t.curveOfCollection}</Note>
          <BackfillOffer />
        </>
      )}
      {unpriced > 0 && <Note>{t.unpriced(unpriced, formatCards(unpriced))}</Note>}
    </>
  )
}
