import { Button, Menu, Title } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { decksQuery, useEditDeck } from '../../api/decks.ts'
import { fullName } from '../../format.ts'
import type { CardDetail } from '../../shared/api.ts'
import type { Deck } from '../../shared/decks.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { describeEdit } from '../decks/describe.ts'
import classes from './CopiesInDecks.module.css'
import { DeckLinks } from './DeckLinks.tsx'
import { t } from './messages.ts'
import { MoreButton, SplitButton } from './SplitButton.tsx'

/** Outside of a deck the card goes to the last changed one. */
export function CopiesInDecks({ card }: { card: CardDetail }) {
  const decks = (useQuery(decksQuery).data ?? []).filter(({ archived }) => !archived)
  const [target] = decks
  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {t.inDecks(new Set(card.decks.map(({ id }) => id)).size)}
      </Title>
      <DeckLinks links={card.decks} decks={decks} />
      {target ? (
        <AddToDeck card={card} target={target} decks={decks} />
      ) : (
        <Button component={Link} to="/decks" variant="default" leftSection={<IconPlus size={16} />}>
          {t.createDeck}
        </Button>
      )}
    </section>
  )
}

function useAddToMain(card: CardDetail, deck: Deck) {
  const edit = useEditDeck(deck.id)
  return () =>
    edit.mutate({
      changes: [{ cardId: card.id, section: 'main', quantity: 1 }],
      message: describeEdit(fullName(card), 1, deck.name),
    })
}

function AddToDeck({ card, target, decks }: { card: CardDetail; target: Deck; decks: Deck[] }) {
  const add = useAddToMain(card, target)
  useShortcuts({ d: add })
  return (
    <SplitButton label={t.addTo(target.name)} variant="default" onClick={add}>
      <Menu position="bottom-end" width={240}>
        <Menu.Target>
          <MoreButton aria-label={t.chooseDeck} variant="default" />
        </Menu.Target>
        <Menu.Dropdown className={classes.menu}>
          {decks.map((deck) => (
            <DeckItem key={deck.id} deck={deck} card={card} />
          ))}
        </Menu.Dropdown>
      </Menu>
    </SplitButton>
  )
}

function DeckItem({ deck, card }: { deck: Deck; card: CardDetail }) {
  return <Menu.Item onClick={useAddToMain(card, deck)}>{deck.name}</Menu.Item>
}
