import { Text, Title, VisuallyHidden } from '@mantine/core'
import { COLOR_LABEL } from '../../../shared/api.ts'
import { CARD_TYPES, type DeckDetail, MANA, type Mana, type DeckStats as Stats } from '../../../shared/decks.ts'
import { ManaSymbol } from '../../components/Mana.tsx'
import { CARD_TYPE_LABEL, formatCards, formatDecimal, formatPrice } from '../../format.ts'
import classes from './DeckStats.module.css'
import { MissingCards } from './MissingCards.tsx'

const MANA_LABEL: Record<Mana, string> = { ...COLOR_LABEL, C: 'Farblos' }

export function DeckStats({ deck: { cards, list, needs, missing, stats } }: { deck: DeckDetail }) {
  if (cards === 0)
    return <Text c="dimmed">Sobald Karten im Deck sind, siehst du hier Manakurve, Farben und Preis.</Text>
  return (
    <div className={classes.stats}>
      <MissingCards needs={needs} missing={missing} />
      <Curve stats={stats} />
      <Colors stats={stats} />
      <Types stats={stats} />
      <section>
        <Title order={2} size="h5">
          Preis
        </Title>
        <Text>
          {formatPrice(stats.price)}
          {list.some(({ section }) => section === 'side') && ' mit Sideboard'}
          {stats.withoutPrice > 0 && `, ${formatCards(stats.withoutPrice)} ohne Preis`}
        </Text>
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
        Manakurve <span className={classes.quiet}>ohne Länder, im Schnitt {formatDecimal(averageManaValue)}</span>
      </Title>
      <ol className={classes.curve}>
        {curve.map((count, manaValue) => {
          const label = manaValue === curve.length - 1 ? `${manaValue}+` : String(manaValue)
          return (
            <li key={label}>
              <VisuallyHidden>
                Manawert {label}: {formatCards(count)}
              </VisuallyHidden>
              <span className={classes.plot} aria-hidden>
                {count > 0 && <span className="mono">{count}</span>}
                <span className={classes.column} style={{ height: share(count, curve) }} />
              </span>
              <span className={`${classes.quiet} mono`} aria-hidden>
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
        Farben
      </Title>
      <table className={classes.table}>
        <thead>
          <tr>
            <th>
              <VisuallyHidden>Farbe</VisuallyHidden>
            </th>
            <th colSpan={2}>Symbole in Kosten</th>
            <th>Länder</th>
            <th>Andere Quellen</th>
          </tr>
        </thead>
        <tbody>
          {used.map((mana) => (
            <tr key={mana}>
              <th scope="row" title={MANA_LABEL[mana]}>
                <ManaSymbol symbol={mana} />
              </th>
              <td className="mono">{symbols[mana]}</td>
              <td className={classes.barCell}>
                <span
                  className={classes.bar}
                  style={{
                    width: share(symbols[mana], Object.values(symbols)),
                    background: `var(--mana-${mana === 'C' ? 'none' : mana.toLowerCase()})`,
                  }}
                />
              </td>
              <td className="mono">{sources[mana].lands}</td>
              <td className="mono">{sources[mana].others}</td>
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
        Kartentypen
      </Title>
      <table className={classes.table}>
        <tbody>
          {CARD_TYPES.filter((type) => types[type] > 0).map((type) => (
            <tr key={type}>
              <th scope="row">{CARD_TYPE_LABEL[type]}</th>
              <td className="mono">{types[type]}</td>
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
