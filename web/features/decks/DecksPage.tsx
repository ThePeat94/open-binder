import { Button, Text, TextInput } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconClipboardText, IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { Format } from '../../../shared/api.ts'
import { type DeckSummary, MAX_DECK_NAME } from '../../../shared/decks.ts'
import { decksQuery, useCreateDeck } from '../../api/decks.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { ManaSymbol } from '../../components/Mana.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { FORMAT_LABEL, formatCards } from '../../format.ts'
import list from '../collections/CollectionsPage.module.css'
import classes from './DecksPage.module.css'
import { describeMissing } from './describe.ts'
import { FormatSelect } from './FormatSelect.tsx'
import { NewDeckFromListModal } from './ListModals.tsx'
import { t } from './messages.ts'

export function DecksPage() {
  const decks = useQuery(decksQuery)
  const [pasting, pasteActions] = useDisclosure(false)
  return (
    <AppFrame header={<PageTitle>{t.decks}</PageTitle>}>
      <div className={list.page}>
        {decks.isError && <LoadError error={decks.error} onRetry={() => void decks.refetch()} />}
        {decks.isSuccess && (
          <>
            {decks.data.length > 0 ? (
              <ul className={list.list}>
                {decks.data.map((deck) => (
                  <Row key={deck.id} deck={deck} />
                ))}
              </ul>
            ) : (
              <Text mb="lg">{t.firstDeck}</Text>
            )}
            <CreateForm isFirst={decks.data.length === 0} onPaste={pasteActions.open} />
            <NewDeckFromListModal opened={pasting} onClose={pasteActions.close} />
          </>
        )}
      </div>
    </AppFrame>
  )
}

function CreateForm({ isFirst, onPaste }: { isFirst: boolean; onPaste: () => void }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [format, setFormat] = useState<Format | null>(null)
  const create = useCreateDeck(({ id }) => navigate({ to: '/decks/$deckId', params: { deckId: String(id) } }))
  return (
    <form
      className={classes.create}
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim()) create.mutate({ name: name.trim(), format })
      }}
    >
      <TextInput
        aria-label={t.newDeckName}
        placeholder={t.newDeckExample}
        maxLength={MAX_DECK_NAME}
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
      />
      <FormatSelect value={format} onChange={setFormat} />
      <Button
        type="submit"
        variant={isFirst ? 'filled' : 'default'}
        leftSection={<IconPlus size={16} />}
        disabled={!name.trim()}
        loading={create.isPending}
      >
        {t.createDeck}
      </Button>
      <Button variant="default" leftSection={<IconClipboardText size={16} />} onClick={onPaste}>
        {t.pasteList}
      </Button>
    </form>
  )
}

function Row({ deck }: { deck: DeckSummary }) {
  const { missing, problems } = deck
  return (
    <li>
      <Link className={classes.row} to="/decks/$deckId" params={{ deckId: String(deck.id) }}>
        <span className={classes.name}>{deck.name}</span>
        <span className={classes.cards}>{formatCards(deck.cards)}</span>
        <span className={classes.details}>
          {deck.colors.length > 0 && (
            <span>
              {deck.colors.map((color) => (
                <ManaSymbol key={color} symbol={color} />
              ))}
            </span>
          )}
          <span>{deck.format ? FORMAT_LABEL[deck.format] : t.noFormat}</span>
          <span>{deck.built ? t.built : t.idea}</span>
          {problems.length > 0 && <span className={classes.problems}>{t.ruleProblems(problems.length)}</span>}
        </span>
        {deck.cards > 0 && (
          <span className={missing.cards > 0 ? classes.missing : classes.complete}>{describeMissing(missing)}</span>
        )}
      </Link>
    </li>
  )
}
