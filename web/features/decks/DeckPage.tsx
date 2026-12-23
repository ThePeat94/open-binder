import { Button, Switch, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconAlertTriangle, IconClipboardText } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { DeckDetail } from '../../../shared/decks.ts'
import { deckQuery, useUpdateDeck } from '../../api/decks.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { runUndo } from '../../components/undo.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { DeckHeading } from './DeckHeading.tsx'
import { DeckList } from './DeckList.tsx'
import classes from './DeckPage.module.css'
import { describeMissing } from './describe.ts'
import { FormatSelect } from './FormatSelect.tsx'
import { shownCardIds } from './groupDeck.ts'
import { ImportListModal } from './ListModals.tsx'

const route = getRouteApi('/decks/$deckId')

export function DeckPage() {
  const id = Number(route.useParams().deckId)
  const { data: deck, error, refetch } = useQuery(deckQuery(id))
  const { selectedId, open, panel } = useCardPanel(deck ? shownCardIds(deck.list) : [])
  const [importing, importActions] = useDisclosure(false)
  useShortcuts({ z: runUndo })

  return (
    <AppFrame header={deck && <DeckHeading deck={deck} onImport={importActions.open} />} aside={panel}>
      {error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        deck && (
          <>
            <Settings deck={deck} />
            <Problems deck={deck} />
            {deck.list.length > 0 ? (
              <DeckList deck={deck} selectedId={selectedId} onSelect={open} />
            ) : (
              <EmptyDeck onImport={importActions.open} />
            )}
            <ImportListModal deck={deck} opened={importing} onClose={importActions.close} />
          </>
        )
      )}
    </AppFrame>
  )
}

function EmptyDeck({ onImport }: { onImport: () => void }) {
  return (
    <>
      <Text mb="md">Noch keine Karten in diesem Deck.</Text>
      <Button leftSection={<IconClipboardText size={16} />} onClick={onImport}>
        Liste einfügen
      </Button>
    </>
  )
}

function Settings({ deck }: { deck: DeckDetail }) {
  const update = useUpdateDeck(deck.id)
  const { cards, missing, stats } = deck
  return (
    <div className={classes.settings}>
      <FormatSelect value={deck.format} onChange={(format) => update.mutate({ format })} />
      <Switch
        label="Gebaut"
        classNames={{ body: classes.switch }}
        checked={deck.built}
        onChange={(event) => update.mutate({ built: event.currentTarget.checked })}
      />
      {cards > 0 && (
        <Text className={classes.summary}>
          {formatCards(cards)}, {formatPrice(stats.price)}
          <span className={missing.cards > 0 ? classes.missing : undefined}>{describeMissing(missing)}</span>
        </Text>
      )}
    </div>
  )
}

/** Problems of single cards are shown next to the card. */
function Problems({ deck }: { deck: DeckDetail }) {
  const problems = deck.problems.filter(({ oracleId }) => oracleId === null)
  if (!problems.length || !deck.list.length) return null
  return (
    <ul className={classes.problems}>
      {problems.map(({ message }) => (
        <li key={message}>
          <IconAlertTriangle size={16} aria-hidden />
          {message}
        </li>
      ))}
    </ul>
  )
}
