import { Button, Select, Text, Title } from '@mantine/core'
import { IconClipboardText } from '@tabler/icons-react'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import { DeckList } from './DeckList.tsx'
import { DeckPiles } from './DeckPiles.tsx'
import classes from './DeckView.module.css'
import { GROUPINGS } from './groupDeck.ts'
import { MissingSummary } from './MissingSummary.tsx'
import { t } from './messages.ts'
import { Problems } from './Problems.tsx'
import { useDeckLayout } from './useDeckLayout.ts'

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
  const { grouping, setGrouping, view, setView } = useDeckLayout()
  const showsPiles = view === 'grid' && !beside
  const List = showsPiles ? DeckPiles : DeckList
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
          <Problems deck={deck} withCards={showsPiles} />
          {!beside && (
            <div className={classes.layout}>
              <Select
                aria-label={t.groupBy}
                className={classes.grouping}
                allowDeselect={false}
                data={GROUPINGS.map((value) => ({ value, label: t.groupings[value] }))}
                value={grouping}
                onChange={(next) => next && setGrouping(next)}
              />
              <ViewToggle view={view} onChange={setView} rows="list" />
            </div>
          )}
          <List deck={deck} selectedId={selectedId} onSelect={onSelect} />
        </>
      )}
    </>
  )
}

function EmptyDeck({ deck, beside, onImport }: Pick<Props, 'deck' | 'beside' | 'onImport'>) {
  if (beside) return <Text>{t.emptyDeck}</Text>
  return (
    <>
      <Text mb="md">{needsCommander(deck.format) ? t.noCommanderHint : t.emptyDeckHint}</Text>
      <Button variant="default" leftSection={<IconClipboardText size={16} />} onClick={onImport}>
        {t.pasteList}
      </Button>
    </>
  )
}
