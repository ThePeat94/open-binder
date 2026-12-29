import { Button, Group, Text, Title } from '@mantine/core'
import { IconClipboardText, IconSearch } from '@tabler/icons-react'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { formatCards, formatPrice } from '../../format.ts'
import { DeckList } from './DeckList.tsx'
import classes from './DeckView.module.css'
import { MissingSummary } from './MissingSummary.tsx'
import { t } from './messages.ts'
import { Problems } from './Problems.tsx'
import { COMMANDER_SEARCH, useDeckUrl } from './useDeckSearch.ts'

type Props = {
  deck: DeckDetail
  /** Beside the search only the content matters. */
  beside: boolean
  selectedId: string
  onSelect: (id: string) => void
  onImport: () => void
}

export function DeckView({ deck, beside, selectedId, onSelect, onImport }: Props) {
  const isEmpty = deck.list.length === 0
  return (
    <>
      {beside && (
        <Title order={2} size="h4">
          {deck.name}
        </Title>
      )}
      <div className={classes.summary}>
        {beside && !isEmpty && (
          <span>
            {formatCards(deck.cards)}, {formatPrice(deck.price)}
          </span>
        )}
        <MissingSummary deck={deck} />
      </div>
      {isEmpty ? (
        <EmptyDeck deck={deck} beside={beside} onImport={onImport} />
      ) : (
        <>
          <Problems deck={deck} />
          <DeckList deck={deck} selectedId={selectedId} onSelect={onSelect} />
        </>
      )}
    </>
  )
}

function EmptyDeck({ deck, beside, onImport }: Pick<Props, 'deck' | 'beside' | 'onImport'>) {
  const { update } = useDeckUrl()
  if (beside) return <Text>{t.emptyDeck}</Text>
  return (
    <>
      <Text mb="md">{t.emptyDeckHint}</Text>
      <Group gap="xs">
        {needsCommander(deck.format) && (
          <Button leftSection={<IconSearch size={16} />} onClick={() => update(COMMANDER_SEARCH)}>
            {t.findCommander}
          </Button>
        )}
        <Button variant="default" leftSection={<IconClipboardText size={16} />} onClick={onImport}>
          {t.pasteList}
        </Button>
      </Group>
    </>
  )
}
