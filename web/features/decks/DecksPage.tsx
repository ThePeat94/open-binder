import { Button, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconClipboardText } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { DeckSummary } from '../../../shared/decks.ts'
import { decksQuery } from '../../api/decks.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { ManaSymbol } from '../../components/Mana.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { FORMAT_LABEL, formatCards } from '../../format.ts'
import classes from './DecksPage.module.css'
import { describeMissing } from './describe.ts'
import { NewDeckFromListModal } from './ListModals.tsx'
import { t } from './messages.ts'
import { NewDeck } from './NewDeck.tsx'
import { useComparison } from './useComparison.ts'

export function DecksPage() {
  const decks = useQuery(decksQuery)
  const navigate = useNavigate()
  const [pasting, pasteActions] = useDisclosure(false)
  return (
    <AppFrame header={<PageTitle>{t.decks}</PageTitle>}>
      <div className={classes.page}>
        {decks.isError && <LoadError error={decks.error} onRetry={() => void decks.refetch()} />}
        {decks.isSuccess && (
          <>
            {decks.data.length > 0 ? (
              <ul className={classes.list}>
                {decks.data.map((deck) => (
                  <Row key={deck.id} deck={deck} />
                ))}
              </ul>
            ) : (
              <Text mb="lg">{t.firstDeck}</Text>
            )}
            <NewDeck
              label={t.createDeck}
              variant={decks.data.length === 0 ? 'filled' : 'default'}
              onCreated={({ id }) => navigate({ to: '/decks/$deckId', params: { deckId: String(id) } })}
            >
              <Button variant="default" leftSection={<IconClipboardText size={16} />} onClick={pasteActions.open}>
                {t.pasteList}
              </Button>
            </NewDeck>
            <NewDeckFromListModal opened={pasting} onClose={pasteActions.close} />
          </>
        )}
      </div>
    </AppFrame>
  )
}

function Row({ deck }: { deck: DeckSummary }) {
  const { missing, problems } = deck
  const [isCompared] = useComparison()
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
        {isCompared && deck.cards > 0 && (
          <span className={missing.cards > 0 ? classes.missing : classes.complete}>{describeMissing(missing)}</span>
        )}
      </Link>
    </li>
  )
}
