import { Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import type { CardDetail } from '../../../shared/api.ts'
import type { Finish } from '../../../shared/collections.ts'
import { cardPricesQuery } from '../../api/prices.ts'
import { FINISH_LABEL, fullName } from '../../format.ts'
import classes from './CardPriceHistory.module.css'
import { t } from './messages.ts'
import { Note } from './Note.tsx'
import { PriceCurve } from './PriceCurve.tsx'

const HEIGHT = 160
const FINISH_COLOR: Record<Finish, string> = {
  nonfoil: 'var(--chart-1)',
  foil: 'var(--chart-2)',
  etched: 'var(--chart-3)',
}

export function CardPriceHistory({ card }: { card: CardDetail }) {
  const { data: history, isError } = useQuery(cardPricesQuery(card.id))
  if (isError || history?.days.length === 0) return null
  return (
    <section className={classes.history}>
      <Title order={3} size="h5" mb="xs">
        {t.priceHistory}
      </Title>
      {history ? (
        <PriceCurve
          label={t.priceHistoryOf(fullName(card))}
          height={HEIGHT}
          days={history.days}
          series={history.series.map(({ finish, prices }) => ({
            label: FINISH_LABEL[finish],
            color: FINISH_COLOR[finish],
            values: prices,
          }))}
        />
      ) : (
        <div style={{ height: HEIGHT }} />
      )}
      {card.finishes.includes('etched') && card.eurEtched === null && <Note>{t.noEtchedPrice}</Note>}
    </section>
  )
}
