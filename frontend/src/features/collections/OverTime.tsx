import { SegmentedControl } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { growthQuery } from '../../api/entries.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { LazyPriceChart } from '../prices/LazyPriceChart.tsx'
import { Note } from '../prices/Note.tsx'
import { ValueHistory } from '../prices/ValueHistory.tsx'
import { t } from './messages.tsx'
import classes from './OverTime.module.css'
import type { Measure } from './shares.ts'

type HistoryProps = { collection?: number | undefined; height: number }

/** How the value or the number of cards has changed. Without a collection it covers all of them. */
export function OverTime({ title, ...props }: HistoryProps & { title?: ReactNode }) {
  const [measure, setMeasure] = useLocalStorage<Measure>({
    key: 'over-time',
    defaultValue: 'value',
    getInitialValueInEffect: false,
  })
  return (
    <>
      <div className={classes.toolbar}>
        {title}
        <SegmentedControl
          aria-label={t.whatOverTime}
          value={measure}
          onChange={(value) => setMeasure(value as Measure)}
          data={[
            { value: 'value', label: t.measure.value },
            { value: 'cards', label: t.measure.cards },
          ]}
        />
      </div>
      {measure === 'value' ? <ValueHistory {...props} /> : <CardsHistory {...props} />}
    </>
  )
}

function CardsHistory({ collection, height }: HistoryProps) {
  const { data: growth, error, refetch } = useQuery(growthQuery(collection))
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />
  if (!growth) return <div style={{ height }} />
  if (growth.days.length === 0) return null
  return (
    <>
      <LazyPriceChart
        label={t.cardsOverTime}
        height={height}
        days={growth.days}
        series={[{ label: t.inTotal, color: 'var(--chart-1)', values: growth.cards }]}
        unit="cards"
      />
      <Note>{t.cardsCountFrom}</Note>
    </>
  )
}
