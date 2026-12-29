import { Button, Title, UnstyledButton } from '@mantine/core'
import { IconCopy } from '@tabler/icons-react'
import { useState } from 'react'
import type { DeckNeed, DeckSummary } from '../../../shared/decks.ts'
import { listName } from '../../../shared/deckText.ts'
import { copyText } from '../../copyText.ts'
import { formatCards, formatPrice } from '../../format.ts'
import { describeMissing } from './describe.ts'
import classes from './MissingCards.module.css'
import { t } from './messages.ts'

const SHORT = 5

type Props = { needs: DeckNeed[]; missing: DeckSummary['missing'] }

/** Starts with the most expensive cards. */
export function MissingCards({ needs, missing }: Props) {
  const [isOpen, setOpen] = useState(false)
  const total = ({ missing, price }: DeckNeed) => missing * (price ?? 0)
  const cards = needs.filter(({ missing }) => missing > 0).sort((a, b) => total(b) - total(a))
  if (!cards.length) return null

  const copy = () =>
    copyText(
      cards.map(({ missing, name }) => `${missing} ${listName(name)}\n`).join(''),
      t.shoppingListCopied(formatCards(missing.cards)),
    )
  return (
    <section>
      <div className={classes.heading}>
        <Title order={2} size="h5">
          {describeMissing(missing)}
        </Title>
        <Button size="xs" variant="default" leftSection={<IconCopy size={14} />} onClick={() => void copy()}>
          {t.copy}
        </Button>
      </div>
      <ul className={classes.cards}>
        {cards.slice(0, isOpen ? undefined : SHORT).map((need) => (
          <li key={need.oracleId}>
            <span className="numbers">{need.missing}×</span>
            <span className={classes.name}>{need.name}</span>
            <span className="numbers">{formatPrice(need.price === null ? null : total(need))}</span>
          </li>
        ))}
      </ul>
      {cards.length > SHORT && (
        <UnstyledButton className={classes.more} aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
          {isOpen ? t.showFewer : t.showAll(cards.length)}
        </UnstyledButton>
      )}
    </section>
  )
}
