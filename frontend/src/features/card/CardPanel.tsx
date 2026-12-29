import { ActionIcon, Skeleton, Text, Tooltip } from '@mantine/core'
import { IconArrowLeft, IconChevronLeft, IconChevronRight, IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { cardQuery } from '../../api/cards.ts'
import type { DeckDetail } from '../../shared/decks.ts'
import { useIsWide } from '../../useIsWide.ts'
import { CardPriceHistory } from '../prices/CardPriceHistory.tsx'
import { CardFacts } from './CardFacts.tsx'
import classes from './CardPanel.module.css'
import { CardPicture, type Side } from './CardPicture.tsx'
import { CardTags } from './CardTags.tsx'
import { CardText } from './CardText.tsx'
import { CopiesHere } from './CopiesHere.tsx'
import { CopiesInDecks } from './CopiesInDecks.tsx'
import { t } from './messages.ts'
import { OwnedCopies } from './OwnedCopies.tsx'
import { Printings } from './Printings.tsx'
import { useAddCard } from './useAddCard.ts'

type Props = {
  id: string
  /** The deck whose page is open. */
  deck: DeckDetail | undefined
  onClose: () => void
  onSelect: (id: string) => void
  onPrevious: (() => void) | undefined
  onNext: (() => void) | undefined
}

/** Where a card meets the collections and decks: beside the page on wide screens, a page of its own on phones. */
export function CardPanel({ id, deck, onClose, onSelect, onPrevious, onNext }: Props) {
  const isWide = useIsWide()
  const { data: card, isError } = useQuery(cardQuery(id))
  const { target } = useAddCard()
  const [from, setFrom] = useState<Side>()
  const go = (side: Side, step: (() => void) | undefined) =>
    step &&
    (() => {
      setFrom(side)
      step()
    })

  return (
    <section aria-label={t.cardDetails}>
      <div className={classes.bar}>
        <Tooltip label={`${t.close} (Esc)`}>
          <ActionIcon className={classes.close} aria-label={t.close} onClick={onClose}>
            {isWide ? <IconX size={20} /> : <IconArrowLeft size={22} />}
          </ActionIcon>
        </Tooltip>
        <Tooltip label={`${t.previousCard} (←)`}>
          <ActionIcon aria-label={t.previousCard} disabled={!onPrevious} onClick={go('left', onPrevious)}>
            <IconChevronLeft size={22} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={`${t.nextCard} (→)`}>
          <ActionIcon aria-label={t.nextCard} disabled={!onNext} onClick={go('right', onNext)}>
            <IconChevronRight size={22} />
          </ActionIcon>
        </Tooltip>
      </div>
      {isError ? (
        <Text>{t.unknownCard}</Text>
      ) : card ? (
        <div key={card.id} className={classes.details}>
          <div>
            <CardPicture
              card={card}
              color={target?.color ?? 'gray'}
              from={from}
              onPrevious={go('left', onPrevious)}
              onNext={go('right', onNext)}
            />
            <CardFacts card={card} />
          </div>
          {deck && <CopiesHere card={card} deck={deck} />}
          <OwnedCopies card={card} variant={deck ? 'default' : 'filled'} />
          {!deck && <CopiesInDecks card={card} />}
          <CardTags card={card} />
          <CardPriceHistory card={card} />
          <Printings card={card} onSelect={onSelect} />
          <CardText card={card} />
        </div>
      ) : (
        <Skeleton height={420} />
      )}
    </section>
  )
}
