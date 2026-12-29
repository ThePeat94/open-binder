import { Button, Select, Text } from '@mantine/core'
import { IconClipboardText } from '@tabler/icons-react'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { type DeckDetail, needsCommander } from '../../shared/decks.ts'
import { DeckList } from './DeckList.tsx'
import { DeckPiles } from './DeckPiles.tsx'
import classes from './DeckView.module.css'
import { GROUPINGS } from './groupDeck.ts'
import { MissingSummary } from './MissingSummary.tsx'
import { t } from './messages.ts'
import { Problems } from './Problems.tsx'
import { useDeckLayout } from './useDeckLayout.ts'

type Props = { deck: DeckDetail; selectedId: string; onSelect: (id: string) => void; onImport: () => void }

export function DeckView({ deck, selectedId, onSelect, onImport }: Props) {
  const { grouping, setGrouping, view, setView } = useDeckLayout()
  const showsPiles = view === 'grid'
  const List = showsPiles ? DeckPiles : DeckList
  if (deck.list.length === 0) {
    return (
      <>
        <Text mb="md">{needsCommander(deck.format) ? t.noCommanderHint : t.emptyDeckHint}</Text>
        <Button variant="default" leftSection={<IconClipboardText size={16} />} onClick={onImport}>
          {t.pasteList}
        </Button>
      </>
    )
  }
  return (
    <>
      <div className={classes.summary}>
        <MissingSummary deck={deck} />
      </div>
      <Problems deck={deck} withCards={showsPiles} />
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
      <List deck={deck} selectedId={selectedId} onSelect={onSelect} />
    </>
  )
}
