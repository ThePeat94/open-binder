import { Text, Title, VisuallyHidden } from '@mantine/core'
import { CARD_TYPES, type DeckDetail, MANA, type Mana, type DeckStats as Stats } from '../../../shared/decks.ts'
import { ManaSymbol } from '../../components/Mana.tsx'
import { CARD_TYPE_LABEL, COLOR_LABEL, formatCards, formatDecimal, formatPrice } from '../../format.ts'
import classes from './DeckStats.module.css'
import { MissingCards } from './MissingCards.tsx'
import { t } from './messages.ts'
import { useComparison } from './useComparison.ts'

const MANA_LABEL: Record<Mana, string> = { ...COLOR_LABEL, C: t.colorless }

export function DeckStats({ deck: { cards, list, needs, missing, stats } }: { deck: DeckDetail }) {
  const [isCompared] = useComparison()
  if (cards === 0) return <Text c="dimmed">{t.noStatistics}</Text>
  const hasSideboard = list.some(({ section }) => section === 'side')
  const withoutPrice = stats.withoutPrice > 0 ? formatCards(stats.withoutPrice) : null
  return (
    <div className={classes.stats}>
      {isCompared && <MissingCards needs={needs} missing={missing} />}
      <Curve stats={stats} />
      <Colors stats={stats} />
      <Types stats={stats} />
      <section>
        <Title order={2} size="h5">
          {t.price}
        </Title>
        <Text>{t.total(formatPrice(stats.price), hasSideboard, withoutPrice)}</Text>
      </section>
    </div>
  )
}

const share = (value: number, values: number[]) => `${(100 * value) / Math.max(1, ...values)}%`

function Curve({ stats: { curve, averageManaValue } }: { stats: Stats }) {
  if (averageManaValue === null) return null
  return (
    <section>
      <Title order={2} size="h5">
        {t.manaCurve} <span className={classes.quiet}>{t.average(formatDecimal(averageManaValue))}</span>
      </Title>
      <ol className={classes.curve}>
        {curve.map((count, manaValue) => {
          const label = manaValue === curve.length - 1 ? `${manaValue}+` : String(manaValue)
          return (
            <li key={label}>
              <VisuallyHidden>{t.cardsWithManaValue(label, formatCards(count))}</VisuallyHidden>
              <span className={classes.plot} aria-hidden>
                {count > 0 && <span className="numbers">{count}</span>}
                <span className={classes.column} style={{ height: share(count, curve) }} />
              </span>
              <span className={`${classes.quiet} numbers`} aria-hidden>
                {label}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Colors({ stats: { symbols, sources } }: { stats: Stats }) {
  const used = MANA.filter((mana) => symbols[mana] > 0 || sources[mana].lands + sources[mana].others > 0)
  if (!used.length) return null
  return (
    <section>
      <Title order={2} size="h5">
        {t.colors}
      </Title>
      <table className={classes.table}>
        <thead>
          <tr>
            <th>
              <VisuallyHidden>{t.color}</VisuallyHidden>
            </th>
            <th colSpan={2}>{t.symbolsInCosts}</th>
            <th>{t.lands}</th>
            <th>{t.otherSources}</th>
          </tr>
        </thead>
        <tbody>
          {used.map((mana) => (
            <tr key={mana}>
              <th scope="row" title={MANA_LABEL[mana]}>
                <ManaSymbol symbol={mana} />
              </th>
              <td className="numbers">{symbols[mana]}</td>
              <td className={classes.barCell}>
                <span
                  className={classes.bar}
                  style={{
                    width: share(symbols[mana], Object.values(symbols)),
                    background: `var(--mana-${mana === 'C' ? 'none' : mana.toLowerCase()})`,
                  }}
                />
              </td>
              <td className="numbers">{sources[mana].lands}</td>
              <td className="numbers">{sources[mana].others}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Types({ stats: { types } }: { stats: Stats }) {
  return (
    <section>
      <Title order={2} size="h5">
        {t.cardTypes}
      </Title>
      <table className={classes.table}>
        <tbody>
          {CARD_TYPES.filter((type) => types[type] > 0).map((type) => (
            <tr key={type}>
              <th scope="row">{CARD_TYPE_LABEL[type]}</th>
              <td className="numbers">{types[type]}</td>
              <td className={classes.barCell}>
                <span className={classes.bar} style={{ width: share(types[type], Object.values(types)) }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
