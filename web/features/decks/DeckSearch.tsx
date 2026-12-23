import { Checkbox, Select, Text } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import type { CardSummary } from '../../../shared/api.ts'
import { needsCommander } from '../../../shared/deckRules.ts'
import { type DeckDetail, SECTIONS, type Section } from '../../../shared/decks.ts'
import { useEditDeck } from '../../api/decks.ts'
import { AddButton } from '../../components/AddButton.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { ResultToolbar } from '../../components/ResultToolbar.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import { CardGrid } from '../search/CardGrid.tsx'
import { SORT_OPTIONS } from '../search/sortOptions.ts'
import classes from './DeckSearch.module.css'
import { describeEdit } from './describe.ts'
import { useDeckSearch, useDeckUrl } from './useDeckSearch.ts'

const TARGET_LABEL: Record<Section, string> = {
  commander: 'Als Commander',
  main: 'Ins Hauptdeck',
  side: 'Ins Sideboard',
  maybe: 'Zu „Vielleicht“',
}

type Props = { deck: DeckDetail; selectedId: string; onSelect: (id: string) => void }

export function DeckSearch({ deck, selectedId, onSelect }: Props) {
  const { sort, desc, all, to, update } = useDeckUrl()
  const { fit, results, cards, total } = useDeckSearch(deck)
  const edit = useEditDeck(deck.id)
  const add = (card: CardSummary) => {
    edit.mutate({ changes: [{ cardId: card.id, section: to, quantity: 1 }], message: describeEdit(card.name, 1) })
    if (to === 'commander') update({ to: 'main' })
  }

  const copies = Map.groupBy(deck.list, ({ card }) => card.oracleId)
  const count = (card: CardSummary) =>
    (copies.get(card.oracleId) ?? []).reduce((sum, { quantity }) => sum + quantity, 0)
  const targets = SECTIONS.filter(
    (section) => section !== 'commander' || !deck.format || needsCommander(deck.format) || to === 'commander',
  )

  if (results.isError) return <LoadError error={results.error} onRetry={() => void results.refetch()} />
  return (
    <>
      <div className={classes.options}>
        {fit && (
          <Checkbox
            label={
              <>
                Nur passende <code className={classes.fit}>{fit}</code>
              </>
            }
            classNames={{ body: classes.checkbox }}
            checked={!all}
            onChange={(event) => update({ all: !event.currentTarget.checked })}
          />
        )}
        <Select
          aria-label="Karten hinzufügen"
          size="xs"
          leftSection={<IconPlus size={14} />}
          allowDeselect={false}
          data={targets.map((section) => ({ value: section, label: TARGET_LABEL[section] }))}
          value={to}
          onChange={(section) => section && update({ to: section })}
        />
      </div>
      <ResultToolbar
        summary={formatCards(total)}
        sort={sort}
        desc={desc}
        options={SORT_OPTIONS}
        onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
      />
      {results.isSuccess && total === 0 && (
        <Text>
          Keine Karte passt zu dieser Suche. {fit && !all && 'Schalte „Nur passende“ aus, um auch andere zu sehen.'}
        </Text>
      )}
      <CardGrid
        items={cards.map((card) => ({
          key: card.id,
          card,
          count: count(card),
          note: formatPrice(card.price),
          action: <AddButton label={`${card.name} hinzufügen`} onClick={() => add(card)} />,
        }))}
        selectedId={selectedId}
        onSelect={onSelect}
      />
      <LoadMore results={results} />
    </>
  )
}
