import { Button, Group, Switch, Text, Title } from '@mantine/core'
import { IconAlertTriangle, IconClipboardText, IconSearch } from '@tabler/icons-react'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { useUpdateDeck } from '../../api/decks.ts'
import { formatCards, formatPrice } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import { DeckList } from './DeckList.tsx'
import classes from './DeckView.module.css'
import { describeMissing } from './describe.ts'
import { FormatSelect } from './FormatSelect.tsx'
import { t } from './messages.ts'
import { useComparison } from './useComparison.ts'
import { useDeckUrl } from './useDeckSearch.ts'

type Props = {
  deck: DeckDetail
  /** Beside the search only the content matters. */
  beside: boolean
  selectedId: string
  onSelect: (id: string) => void
  onImport: () => void
}

export function DeckView({ deck, beside, selectedId, onSelect, onImport }: Props) {
  return (
    <>
      {beside && (
        <Title order={2} size="h4" mb={4}>
          {deck.name}
        </Title>
      )}
      <div className={classes.settings}>
        {!beside && <Settings deck={deck} />}
        {deck.cards > 0 && <Summary deck={deck} />}
      </div>
      {deck.list.length > 0 ? (
        <>
          <Problems deck={deck} />
          <DeckList deck={deck} selectedId={selectedId} onSelect={onSelect} />
        </>
      ) : (
        <EmptyDeck deck={deck} beside={beside} onImport={onImport} />
      )}
    </>
  )
}

function Settings({ deck }: { deck: DeckDetail }) {
  const update = useUpdateDeck(deck.id)
  return (
    <>
      <FormatSelect className={classes.format} value={deck.format} onChange={(format) => update.mutate({ format })} />
      <Switch
        label={t.built}
        classNames={{ body: classes.switch }}
        checked={deck.built}
        onChange={(event) => update.mutate({ built: event.currentTarget.checked })}
      />
    </>
  )
}

function Summary({ deck: { cards, missing, stats } }: { deck: DeckDetail }) {
  const [isCompared] = useComparison()
  return (
    <div className={classes.summary}>
      <span>
        {formatCards(cards)}, {formatPrice(stats.price)}
      </span>
      {isCompared && (
        <span className={missing.cards > 0 ? classes.missing : classes.complete}>{describeMissing(missing)}</span>
      )}
    </div>
  )
}

const COMMANDER_SEARCH = { tab: 'search', q: 't:legendary t:creature', to: 'commander', all: false } as const

/** Problems of single cards are shown next to the card. */
function Problems({ deck }: { deck: DeckDetail }) {
  const { update } = useDeckUrl()
  const problems = deck.problems.filter(({ oracleId }) => oracleId === null)
  const lacksCommander = needsCommander(deck.format) && !deck.list.some(({ section }) => section === 'commander')
  if (!problems.length) return null
  return (
    <ul className={classes.problems}>
      {problems.map(({ kind, message }) => (
        <li key={message.id}>
          <IconAlertTriangle size={16} aria-hidden />
          {textOf(message)}
          {kind === 'commander' && lacksCommander && (
            <Button variant="default" size="compact-md" onClick={() => update(COMMANDER_SEARCH)}>
              {t.findCommander}
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

function EmptyDeck({ deck, beside, onImport }: Pick<Props, 'deck' | 'beside' | 'onImport'>) {
  const { update } = useDeckUrl()
  return (
    <>
      <Text mb="md">{t.emptyDeck}</Text>
      {!beside && (
        <Group gap="xs">
          {needsCommander(deck.format) ? (
            <Button leftSection={<IconSearch size={16} />} onClick={() => update(COMMANDER_SEARCH)}>
              {t.findCommander}
            </Button>
          ) : (
            <Button leftSection={<IconSearch size={16} />} onClick={() => update({ tab: 'search' })}>
              {t.findCards}
            </Button>
          )}
          <Button variant="default" leftSection={<IconClipboardText size={16} />} onClick={onImport}>
            {t.pasteList}
          </Button>
        </Group>
      )}
    </>
  )
}
