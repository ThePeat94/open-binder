import { Title } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import type { DeckCard, DeckDetail } from '../../../shared/decks.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { QuietStepper } from '../../components/QuietStepper.tsx'
import { fullName, SECTION_LABEL } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import classes from './DeckPiles.module.css'
import { GROUP_LABEL } from './describe.ts'
import { groupDeck } from './groupDeck.ts'
import { t } from './messages.ts'
import { useDeckEntry } from './useDeckEntry.ts'
import { useDeckLayout } from './useDeckLayout.ts'

type Props = { deck: DeckDetail; selectedId: string; onSelect: (id: string) => void }

/** Every group is a pile of cards that lie on each other, so that their names stay readable. */
export function DeckPiles({ deck, selectedId, onSelect }: Props) {
  const { grouping } = useDeckLayout()
  return (
    <div className={classes.piles}>
      {groupDeck(deck.list, grouping).flatMap(({ section, groups }) =>
        groups.map(({ key, quantity, cards }) => (
          <section key={key ?? section} className={classes.group}>
            <Title order={2} size="h5" className={classes.heading}>
              {key ? GROUP_LABEL[key] : SECTION_LABEL[section]}{' '}
              <span className={`${classes.count} numbers`}>{quantity}</span>
            </Title>
            <ul className={classes.pile}>
              {cards.map((entry) => (
                <Card
                  key={entry.card.id}
                  entry={entry}
                  deck={deck}
                  selected={entry.card.id === selectedId}
                  onSelect={() => onSelect(entry.card.id)}
                />
              ))}
            </ul>
          </section>
        )),
      )}
    </div>
  )
}

type CardProps = { entry: DeckCard; deck: DeckDetail; selected: boolean; onSelect: () => void }

function Card({ entry, deck, selected, onSelect }: CardProps) {
  const { card, quantity } = entry
  const { need, problems, setQuantity } = useDeckEntry(deck, entry)
  const problem = problems.map(({ message }) => textOf(message)).join(' ')
  return (
    <li className={classes.card}>
      <QuietStepper value={quantity} label={fullName(card)} stepsClassName={classes.steps} onChange={setQuantity} />
      <button
        type="button"
        className={classes.picture}
        data-card={card.id}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
      >
        <CardImage src={card.image} card={card} />
      </button>
      <span className={classes.marks}>
        {need && need.missing > 0 && <span className={classes.missing}>{t.copiesMissing(need.missing)}</span>}
        {problem && (
          <span className={classes.problem} title={problem}>
            <IconAlertTriangle size={15} role="img" aria-label={problem} />
          </span>
        )}
      </span>
    </li>
  )
}
