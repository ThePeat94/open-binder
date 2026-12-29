import { Title } from '@mantine/core'
import type { CardDetail } from '../../../shared/api.ts'
import { CardName } from '../../components/CardName.tsx'
import { ManaText } from '../../components/Mana.tsx'
import { formatPrice, RARITY_LABEL } from '../../format.ts'
import classes from './CardFacts.module.css'
import { t } from './messages.ts'

/** Name, printing and price, what someone needs to be sure that this is the card in their hand. */
export function CardFacts({ card }: { card: CardDetail }) {
  const prices = [
    { finish: 'nonfoil', label: t.normal, price: card.eur },
    { finish: 'foil', label: t.foil, price: card.eurFoil },
    { finish: 'etched', label: t.etched, price: card.eurEtched },
  ] as const
  return (
    <div className={classes.facts}>
      <div className={classes.name}>
        <Title order={2} size="h3">
          <CardName card={card} />
        </Title>
        <span className={classes.cost}>
          <ManaText text={card.manaCost} />
        </span>
      </div>
      <p>{card.typeLine}</p>
      <p>
        {card.setName} <span className="numbers">#{card.collectorNumber}</span>,{' '}
        <span style={{ color: `var(--rarity-${card.rarity})` }}>{RARITY_LABEL[card.rarity]}</span>
      </p>
      <dl className={classes.prices}>
        {prices
          .filter(({ finish }) => card.finishes.includes(finish))
          .map(({ finish, label, price }) => (
            <div key={finish}>
              <dt>{label}</dt>
              <dd className="numbers">{formatPrice(price)}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}
