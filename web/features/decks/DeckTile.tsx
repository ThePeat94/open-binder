import { IconAlertTriangle, IconPinFilled } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { DeckSummary } from '../../../shared/decks.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { ManaStrip } from '../../components/ManaStrip.tsx'
import { FORMAT_LABEL, formatCards, formatPrice } from '../../format.ts'
import classes from './DeckTile.module.css'
import { Labels } from './Labels.tsx'
import { MissingSummary } from './MissingSummary.tsx'
import { t } from './messages.ts'

/** The details help to organize decks. */
export function DeckTile({ deck, hasDetails = false }: { deck: DeckSummary; hasDetails?: boolean }) {
  const { format, built, cards, price, labels, problems } = deck
  return (
    <Link className={classes.tile} to="/decks/$deckId" params={{ deckId: String(deck.id) }}>
      <span className={classes.art}>
        <CoverArt cover={deck.cover} />
        {deck.pinned && <IconPinFilled className={classes.pin} size={17} aria-hidden />}
      </span>
      <ManaStrip colors={deck.colors} />
      <span className={classes.name}>{deck.name}</span>
      {hasDetails ? (
        <>
          <span className={classes.details}>
            <span>{format ? FORMAT_LABEL[format] : t.noFormat}</span>
            {!built && <span>{t.idea}</span>}
            {built && cards > 0 && problems.length > 0 && (
              <span className={classes.problems} title={t.ruleProblems(problems.length)}>
                <IconAlertTriangle size={15} role="img" aria-label={t.ruleProblems(problems.length)} />
              </span>
            )}
          </span>
          <span className={classes.details}>
            <span>{formatCards(cards)}</span>
            {cards > 0 && <span>{formatPrice(price)}</span>}
            <MissingSummary deck={deck} />
          </span>
          <span className={classes.labels}>
            <Labels labels={labels} />
          </span>
        </>
      ) : (
        <span className={classes.details}>
          {format && <span>{FORMAT_LABEL[format]}</span>}
          <span>{formatCards(cards)}</span>
        </span>
      )}
    </Link>
  )
}
