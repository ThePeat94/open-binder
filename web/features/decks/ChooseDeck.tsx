import { Modal, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import type { Deck } from '../../../shared/decks.ts'
import { decksQuery } from '../../api/decks.ts'
import { ChoiceList } from '../../components/ChoiceList.tsx'
import { FORMAT_LABEL } from '../../format.ts'
import { t } from './messages.ts'
import { NewDeck } from './NewDeck.tsx'

type Props = { opened: boolean; onClose: () => void; title: string; onChoose: (deck: Deck) => void }

/** Asks for the deck, or the name of a new one, that gets copies of cards from the collection. */
export function ChooseDeck({ opened, onClose, title, onChoose }: Props) {
  const decks = (useQuery(decksQuery).data ?? []).filter(({ archived }) => !archived)
  const choices = decks.map((deck) => ({ ...deck, details: deck.format ? FORMAT_LABEL[deck.format] : t.noFormat }))
  const choose = (deck: Deck) => {
    onClose()
    onChoose(deck)
  }
  return (
    <Modal opened={opened} onClose={onClose} title={title}>
      <Text mb="md">{t.staysInCollection}</Text>
      <ChoiceList choices={choices} onChoose={choose} />
      <Text fw={600} mb={8}>
        {t.newDeck}
      </Text>
      <NewDeck label={t.createAndCopy} variant={decks.length ? 'default' : 'filled'} onCreated={choose} />
    </Modal>
  )
}
