import { Text, Title } from '@mantine/core'
import { formatCards, formatPrice } from '../../format.ts'
import type { DeckDetail } from '../../shared/decks.ts'
import classes from './DeckBesideSearch.module.css'
import { DeckList } from './DeckList.tsx'
import { MissingSummary } from './MissingSummary.tsx'
import { t } from './messages.ts'
import { Problems } from './Problems.tsx'

type Props = { deck: DeckDetail; selectedId: string; onSelect: (id: string) => void }

/** What the deck has so far, while the search finds more cards for it. */
export function DeckBesideSearch({ deck, selectedId, onSelect }: Props) {
  return (
    <section aria-label={t.deck}>
      <Title order={2} size="h4">
        {deck.name}
      </Title>
      {deck.list.length === 0 ? (
        <Text>{t.emptyDeck}</Text>
      ) : (
        <>
          <div className={classes.summary}>
            <span>
              {formatCards(deck.cards)}, {formatPrice(deck.price)}
            </span>
            <MissingSummary deck={deck} />
          </div>
          <Problems deck={deck} withCards={false} />
          <DeckList deck={deck} selectedId={selectedId} onSelect={onSelect} />
        </>
      )}
    </section>
  )
}
