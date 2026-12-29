import { Title, UnstyledButton } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import type { DeckCard, DeckDetail, DeckNeed } from '../../../shared/decks.ts'
import { CardName } from '../../components/CardName.tsx'
import { ManaText } from '../../components/Mana.tsx'
import { QuietStepper } from '../../components/QuietStepper.tsx'
import { formatPrice, fullName, SECTION_LABEL } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import classes from './DeckList.module.css'
import { describeBorrowed, GROUP_LABEL } from './describe.ts'
import { groupDeck } from './groupDeck.ts'
import { t } from './messages.ts'
import { useDeckEntry } from './useDeckEntry.ts'
import { useDeckLayout } from './useDeckLayout.ts'

type Props = { deck: DeckDetail; selectedId: string; onSelect: (id: string) => void }

export function DeckList({ deck, selectedId, onSelect }: Props) {
  const { grouping } = useDeckLayout()
  return groupDeck(deck.list, grouping).map(({ section, quantity, groups }) => (
    <section key={section} className={classes.section} aria-label={SECTION_LABEL[section]}>
      <Title order={2} size="h5" className={classes.heading}>
        {SECTION_LABEL[section]} <span className={`${classes.count} numbers`}>{quantity}</span>
      </Title>
      <div className={classes.groups}>
        {groups.map(({ key, quantity, cards }) => (
          <div key={key} className={classes.group}>
            {key && (
              <Title order={3} size="sm" className={classes.type}>
                {GROUP_LABEL[key]} <span className={`${classes.count} numbers`}>{quantity}</span>
              </Title>
            )}
            <ul className={classes.cards}>
              {cards.map((entry) => (
                <Row
                  key={entry.card.id}
                  entry={entry}
                  deck={deck}
                  selected={entry.card.id === selectedId}
                  onSelect={() => onSelect(entry.card.id)}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  ))
}

type RowProps = { entry: DeckCard; deck: DeckDetail; selected: boolean; onSelect: () => void }

function Row({ entry, deck, selected, onSelect }: RowProps) {
  const { card, quantity } = entry
  const { need, problems, setQuantity } = useDeckEntry(deck, entry)
  return (
    <li className={classes.item} data-selected={selected || undefined}>
      <div className={classes.row}>
        <QuietStepper value={quantity} label={fullName(card)} stepsClassName={classes.steps} onChange={setQuantity} />
        <UnstyledButton
          className={classes.name}
          data-card={card.id}
          aria-current={selected ? 'true' : undefined}
          onClick={onSelect}
        >
          <CardName card={card} />
        </UnstyledButton>
        <span className={classes.facts}>
          {need && <Status need={need} />}
          <span className={classes.cost}>
            <ManaText text={card.manaCost} />
          </span>
          <span className={`${classes.price} numbers`}>
            {formatPrice(card.price === null ? null : card.price * quantity)}
          </span>
        </span>
        {need && need.borrowed > 0 && <span className={classes.note}>{describeBorrowed(need)}</span>}
        {problems.map(({ message }) => (
          <span key={message.id} className={classes.problem}>
            {textOf(message)}
          </span>
        ))}
      </div>
    </li>
  )
}

function Status({ need: { missing, owned, needed } }: { need: DeckNeed }) {
  return (
    <span className={classes.status}>
      {missing > 0 ? (
        <span className={classes.missing}>{t.copiesMissing(missing)}</span>
      ) : (
        owned >= needed && <IconCheck size={16} role="img" aria-label={t.copiesThere} />
      )}
    </span>
  )
}
