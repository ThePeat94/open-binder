import { SegmentedControl, Title, UnstyledButton } from '@mantine/core'
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import {
  MOVER_PERIODS,
  type MoverPeriod,
  type MoversSearch,
  type PriceMover,
  type PriceMovers as PriceMoversData,
} from '../../../shared/prices.ts'
import { CardName } from '../../components/CardName.tsx'
import { CoverArt } from '../../components/CoverArt.tsx'
import { FINISH_LABEL, formatDate, formatPercentChange, formatPrice, formatPriceChange } from '../../format.ts'
import { t } from './messages.ts'
import { Note } from './Note.tsx'
import classes from './PriceMovers.module.css'

type Order = MoversSearch['by']
type Props = {
  movers: PriceMoversData
  days: MoverPeriod
  by: Order
  onChange: (patch: { days?: MoverPeriod; by?: Order }) => void
  selectedId: string
  onSelect: (id: string) => void
}

export function PriceMovers({ movers: { from, to, gains, losses }, days, by, onChange, selectedId, onSelect }: Props) {
  if (!from || !to) return null
  const list = (title: string, movers: PriceMover[]) => (
    <section>
      <Title order={3} size="h5">
        {title}
      </Title>
      {movers.length === 0 && <Note>{t.noCards}</Note>}
      <ul className={classes.list}>
        {movers.map((mover) => (
          <MoverRow
            key={`${mover.card.id} ${mover.finish}`}
            mover={mover}
            by={by}
            active={mover.card.id === selectedId}
            onSelect={() => onSelect(mover.card.id)}
          />
        ))}
      </ul>
    </section>
  )

  return (
    <section className={classes.movers} aria-labelledby="price-movers">
      <div className={classes.toolbar}>
        <Title order={2} size="h3" id="price-movers">
          {t.biggestChanges}
        </Title>
        <SegmentedControl
          aria-label={t.period}
          classNames={{ label: classes.option }}
          value={String(days)}
          onChange={(value) => onChange({ days: Number(value) as MoverPeriod })}
          data={MOVER_PERIODS.map((period) => ({ value: String(period), label: t.days(period) }))}
        />
        <SegmentedControl
          aria-label={t.sortBy}
          classNames={{ label: classes.option }}
          value={by}
          onChange={(value) => onChange({ by: value as Order })}
          data={[
            { value: 'percent', label: t.percent },
            { value: 'amount', label: t.euros },
          ]}
        />
      </div>
      <Note>{t.comparedDays(formatDate(from), formatDate(to))}</Note>
      {gains.length + losses.length === 0 ? (
        <Note>{t.noChanges}</Note>
      ) : (
        <div className={classes.columns}>
          {list(t.gains, gains)}
          {list(t.losses, losses)}
        </div>
      )}
    </section>
  )
}

type RowProps = { mover: PriceMover; by: Order; active: boolean; onSelect: () => void }

function MoverRow({ mover, by, active, onSelect }: RowProps) {
  const { card, finish, quantity, before, now, change, percent } = mover
  const Arrow = change > 0 ? IconArrowUp : IconArrowDown
  return (
    <li>
      <UnstyledButton
        className={classes.row}
        data-card={card.id}
        aria-current={active ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className={classes.art}>
          <CoverArt cover={card} />
        </span>
        <span className={classes.text}>
          <span>
            <span className={classes.name}>
              <CardName card={card} />
            </span>
            <span className={`${classes.change} numbers`} data-direction={change > 0 ? 'up' : 'down'}>
              <Arrow size={14} stroke={2.5} aria-hidden />
              {by === 'percent' ? formatPercentChange(percent) : formatPriceChange(change)}
            </span>
          </span>
          <span>
            <span className={classes.quiet}>
              {[
                `${quantity}×`,
                `${card.setCode.toUpperCase()} #${card.collectorNumber}`,
                finish !== 'nonfoil' && FINISH_LABEL[finish],
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
            <span className={`${classes.quiet} numbers`}>{t.priceNow(formatPrice(now), formatPrice(before))}</span>
          </span>
        </span>
      </UnstyledButton>
    </li>
  )
}
