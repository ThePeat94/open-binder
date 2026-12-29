import { Title, UnstyledButton } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import type { DeckCard, DeckDetail, DeckNeed } from '../../../shared/decks.ts'
import { useEditDeck } from '../../api/decks.ts'
import { ManaText } from '../../components/Mana.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { CARD_TYPE_LABEL, formatPrice, SECTION_LABEL } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import classes from './DeckList.module.css'
import { describeBorrowed, describeEdit } from './describe.ts'
import { groupDeck } from './groupDeck.ts'
import { t } from './messages.ts'
import { useComparison } from './useComparison.ts'

type Props = { deck: DeckDetail; selectedId: string; onSelect: (id: string) => void }

export function DeckList({ deck, selectedId, onSelect }: Props) {
  return groupDeck(deck.list).map(({ section, quantity, groups }) => (
    <section key={section} className={classes.section} aria-label={SECTION_LABEL[section]}>
      <Title order={2} size="h5" className={classes.heading}>
        {SECTION_LABEL[section]} <span className={`${classes.count} numbers`}>{quantity}</span>
      </Title>
      <div className={classes.groups}>
        {groups.map((group) => (
          <div key={group.type} className={classes.group}>
            {group.type && (
              <Title order={3} size="sm" className={classes.type}>
                {CARD_TYPE_LABEL[group.type]} <span className={`${classes.count} numbers`}>{group.quantity}</span>
              </Title>
            )}
            <ul className={classes.cards}>
              {group.cards.map((card) => (
                <Row
                  key={card.card.id}
                  entry={card}
                  deck={deck}
                  selected={card.card.id === selectedId}
                  onSelect={() => onSelect(card.card.id)}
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
  const edit = useEditDeck(deck.id)
  const { card, section, quantity } = entry
  const [isCompared] = useComparison()
  const need =
    !isCompared || section === 'maybe' ? undefined : deck.needs.find(({ oracleId }) => oracleId === card.oracleId)
  const problems = deck.problems.filter(({ oracleId }) => oracleId === card.oracleId)
  return (
    <li className={classes.item} data-selected={selected || undefined}>
      <div className={classes.row}>
        <QuantityStepper
          value={quantity}
          label={card.name}
          onChange={(next) => {
            const change = { cardId: card.id, section, quantity: next - quantity }
            edit.mutate({ changes: [change], message: describeEdit(card.name, change.quantity) })
          }}
        />
        <UnstyledButton
          className={classes.name}
          data-card={card.id}
          aria-current={selected ? 'true' : undefined}
          onClick={onSelect}
        >
          {card.name}
        </UnstyledButton>
        <span className={classes.facts}>
          <span className={classes.status}>{need && <Status need={need} />}</span>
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
  if (missing > 0) return <span className={classes.missing}>{t.copiesMissing(missing)}</span>
  return owned >= needed && <IconCheck size={16} role="img" aria-label={t.copiesThere} />
}
