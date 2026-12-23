import { SegmentedControl, Title, UnstyledButton } from '@mantine/core'
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import {
  MOVER_PERIODS,
  type MoverPeriod,
  type MoversSearch,
  type PriceMover,
  type PriceMovers as PriceMoversData,
} from '../../../shared/prices.ts'
import { FINISH_LABEL, formatDate, formatPercentChange, formatPrice, formatPriceChange } from '../../format.ts'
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
      {movers.length === 0 && <Note>Keine Karte</Note>}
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
        <Title order={2} size="h4" id="price-movers">
          Größte Preisänderungen
        </Title>
        <SegmentedControl
          aria-label="Zeitraum"
          classNames={{ label: classes.option }}
          value={String(days)}
          onChange={(value) => onChange({ days: Number(value) as MoverPeriod })}
          data={MOVER_PERIODS.map((period) => ({ value: String(period), label: `${period} Tage` }))}
        />
        <SegmentedControl
          aria-label="Sortieren nach"
          classNames={{ label: classes.option }}
          value={by}
          onChange={(value) => onChange({ by: value as Order })}
          data={[
            { value: 'percent', label: 'Prozent' },
            { value: 'amount', label: 'Euro' },
          ]}
        />
      </div>
      <Note>
        Preis pro Karte am {formatDate(from)} und am {formatDate(to)}, ohne Karten, die beide Male unter 1 € lagen.
      </Note>
      {gains.length + losses.length === 0 ? (
        <Note>In dieser Zeit hat sich kein Preis verändert.</Note>
      ) : (
        <div className={classes.columns}>
          {list('Gestiegen', gains)}
          {list('Gefallen', losses)}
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
        <span className={classes.name}>{card.name}</span>
        <span className={`${classes.change} mono`} data-direction={change > 0 ? 'up' : 'down'}>
          <Arrow size={14} stroke={2.5} aria-hidden />
          {by === 'percent' ? formatPercentChange(percent) : formatPriceChange(change)}
        </span>
        <span className={classes.quiet}>
          {[
            `${quantity}×`,
            `${card.setCode.toUpperCase()} #${card.collectorNumber}`,
            finish !== 'nonfoil' && FINISH_LABEL[finish],
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
        <span className={`${classes.quiet} mono`}>
          {formatPrice(before)} → {formatPrice(now)}
        </span>
      </UnstyledButton>
    </li>
  )
}
