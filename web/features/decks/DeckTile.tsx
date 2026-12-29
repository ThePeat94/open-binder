import { IconPinFilled } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { DeckSummary } from '../../../shared/decks.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { ManaStrip } from '../../components/ManaStrip.tsx'
import { FORMAT_LABEL, formatCards } from '../../format.ts'
import classes from './DeckTile.module.css'

export function DeckTile({ deck }: { deck: DeckSummary }) {
  return (
    <Link className={classes.tile} to="/decks/$deckId" params={{ deckId: String(deck.id) }}>
      <span className={classes.art}>
        <CoverArt cover={deck.cover} />
        {deck.pinned && <IconPinFilled className={classes.pin} size={17} aria-hidden />}
      </span>
      <ManaStrip colors={deck.colors} />
      <span className={classes.name}>{deck.name}</span>
      <span className={classes.details}>
        {deck.format && <span>{FORMAT_LABEL[deck.format]}</span>}
        <span>{formatCards(deck.cards)}</span>
      </span>
    </Link>
  )
}
