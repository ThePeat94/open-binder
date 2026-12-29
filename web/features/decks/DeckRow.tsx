import { IconAlertTriangle, IconPinFilled } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { DeckSummary } from '../../../shared/decks.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { ManaSymbol } from '../../components/Mana.tsx'
import { FORMAT_LABEL, formatCards, formatPrice } from '../../format.ts'
import classes from './DeckRow.module.css'
import { Labels } from './Labels.tsx'
import { MissingSummary } from './MissingSummary.tsx'
import { t } from './messages.ts'

export function DeckRow({ deck, menu }: { deck: DeckSummary; menu: ReactNode }) {
  const { format, built, cards, price, colors, labels, pinned, problems } = deck
  return (
    <li className={classes.row}>
      <Link className={classes.link} to="/decks/$deckId" params={{ deckId: String(deck.id) }}>
        <span className={classes.art}>
          <CoverArt cover={deck.cover} />
        </span>
        <span className={classes.title}>
          <span className={classes.name}>{deck.name}</span>
          {pinned && <IconPinFilled size={14} aria-hidden />}
        </span>
        <span className={classes.details}>
          <span>
            {colors.map((color) => (
              <ManaSymbol key={color} symbol={color} />
            ))}
          </span>
          <span>{format ? FORMAT_LABEL[format] : t.noFormat}</span>
          {!built && <span>{t.idea}</span>}
          {built && cards > 0 && problems.length > 0 && (
            <span title={t.ruleProblems(problems.length)}>
              <IconAlertTriangle size={15} role="img" aria-label={t.ruleProblems(problems.length)} />
            </span>
          )}
        </span>
        <span className={classes.labels}>
          <MissingSummary deck={deck} />
          <Labels labels={labels} />
        </span>
        <span className={`${classes.cards} numbers`}>{formatCards(cards)}</span>
        <span className={`${classes.price} numbers`}>{formatPrice(cards > 0 ? price : null)}</span>
      </Link>
      {menu}
    </li>
  )
}
