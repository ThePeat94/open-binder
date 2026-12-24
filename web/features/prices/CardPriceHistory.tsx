import { useQuery } from '@tanstack/react-query'
import type { CardDetail } from '../../../shared/api.ts'
import type { Finish } from '../../../shared/collections.ts'
import { cardPricesQuery } from '../../api/prices.ts'
import { FINISH_LABEL } from '../../format.ts'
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
  return (
    <div className={classes.history}>
      {history ? (
        <PriceCurve
          label={t.priceHistory(card.name)}
          height={HEIGHT}
          days={history.days}
          series={history.series.map(({ finish, prices }) => ({
            label: FINISH_LABEL[finish],
            color: FINISH_COLOR[finish],
            prices,
          }))}
        />
      ) : (
        !isError && <div style={{ height: HEIGHT }} />
      )}
      {card.finishes.includes('etched') && card.eurEtched === null && <Note>{t.noEtchedPrice}</Note>}
    </div>
  )
}
