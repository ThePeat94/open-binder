import { Button, Divider, Modal, Text } from '@mantine/core'
import { useDisclosure, useLocalStorage } from '@mantine/hooks'
import { IconArchive, IconClipboardText, IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { DeckSummary } from '../../../shared/decks.ts'
import { decksQuery } from '../../api/decks.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { Mat } from '../../components/Mat.tsx'
import buttons from '../../components/matButtons.module.css'
import { PageTitle } from '../../components/PageTitle.tsx'
import tiles from '../../components/tiles.module.css'
import type { View } from '../../components/ViewToggle.tsx'
import { DeckFilters } from './DeckFilters.tsx'
import { DeckMenu } from './DeckMenu.tsx'
import { DeckRow } from './DeckRow.tsx'
import classes from './DecksPage.module.css'
import { DeckTile } from './DeckTile.tsx'
import { EditDeck } from './EditDeck.tsx'
import { type DeckSort, findDecks, sortDecks } from './findDecks.ts'
import { NewDeckFromListModal } from './ListModals.tsx'
import { t } from './messages.ts'
import { NewDeck } from './NewDeck.tsx'

const route = getRouteApi('/decks')
/** Fewer decks are easy to see at once. */
const MIN_TO_FILTER = 5
const NO_FILTER = { q: '', format: '', colors: '', label: '' } as const

export function DecksPage() {
  const { archive, ...filter } = route.useSearch()
  const navigate = route.useNavigate()
  const decks = useQuery(decksQuery)
  const [sort, setSort] = useLocalStorage<DeckSort>({
    key: 'deck-sort',
    defaultValue: 'changed',
    getInitialValueInEffect: false,
  })
  const [view, setView] = useLocalStorage<View>({
    key: 'decks-view',
    defaultValue: 'grid',
    getInitialValueInEffect: false,
  })
  const [isCreating, createActions] = useDisclosure(false)
  const [isPasting, pasteActions] = useDisclosure(false)
  const [isEditing, editActions] = useDisclosure(false)
  const [edited, setEdited] = useState<DeckSummary>()

  const all = decks.data ?? []
  const here = all.filter(({ archived }) => archived === archive)
  const archived = archive ? 0 : all.length - here.length
  const shown = sortDecks(findDecks(here, filter), sort)
  const isFiltered = Object.values(filter).some(Boolean)
  const menuFor = (deck: DeckSummary, className?: string) => (
    <DeckMenu
      deck={deck}
      className={className}
      onEdit={() => {
        setEdited(deck)
        editActions.open()
      }}
    />
  )
  return (
    <AppFrame
      title={archive ? t.archive : t.decks}
      header={
        archive ? (
          <PageTitle back={{ to: '/decks', label: t.backToDecks }}>{t.archive}</PageTitle>
        ) : (
          <>
            <PageTitle>{t.decks}</PageTitle>
            {all.length > 0 && (
              <>
                <Button
                  visibleFrom="sm"
                  variant="default"
                  leftSection={<IconClipboardText size={17} />}
                  onClick={pasteActions.open}
                >
                  {t.pasteList}
                </Button>
                <Button leftSection={<IconPlus size={17} />} onClick={createActions.open}>
                  {t.createDeck}
                </Button>
              </>
            )}
          </>
        )
      }
    >
      <div className={classes.page}>
        {decks.isError && <LoadError error={decks.error} onRetry={() => void decks.refetch()} />}
        {decks.isSuccess && all.length === 0 && (
          <Mat color="teal">
            <h2 className={classes.start}>{t.firstDeck}</h2>
            <p className={classes.hint}>{t.firstDeckHint}</p>
            <div className={classes.actions}>
              <Button className={buttons.main} leftSection={<IconPlus size={17} />} onClick={createActions.open}>
                {t.createDeck}
              </Button>
              <Button
                className={buttons.other}
                leftSection={<IconClipboardText size={17} />}
                onClick={pasteActions.open}
              >
                {t.pasteList}
              </Button>
            </div>
          </Mat>
        )}

        {(here.length >= MIN_TO_FILTER || isFiltered) && (
          <DeckFilters
            decks={here}
            filter={filter}
            onChange={(patch) =>
              void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true, resetScroll: false })
            }
            sort={sort}
            onSort={setSort}
            view={view}
            onView={setView}
          />
        )}
        <p className={classes.found} aria-live="polite">
          {isFiltered && t.found(shown.length, here.length)}
        </p>
        {decks.isSuccess && all.length > 0 && here.length === 0 && (
          <Text>{archive ? t.emptyArchive : t.allArchived}</Text>
        )}
        {isFiltered && shown.length === 0 && (
          <Button variant="default" onClick={() => void navigate({ search: { archive, ...NO_FILTER }, replace: true })}>
            {t.showAllDecks}
          </Button>
        )}

        {view === 'grid' || here.length < MIN_TO_FILTER ? (
          <ul className={tiles.tiles} aria-label={t.decks}>
            {shown.map((deck) => (
              <li key={deck.id} className={tiles.withMenu}>
                <DeckTile deck={deck} hasDetails />
                {menuFor(deck, tiles.menu)}
              </li>
            ))}
          </ul>
        ) : (
          <ul className={classes.rows} aria-label={t.decks}>
            {shown.map((deck) => (
              <DeckRow key={deck.id} deck={deck} menu={menuFor(deck)} />
            ))}
          </ul>
        )}
        {archived > 0 && (
          <Button
            renderRoot={(props) => <Link to="/decks" search={{ archive: true }} {...props} />}
            variant="subtle"
            className={classes.archive}
            leftSection={<IconArchive size={17} />}
          >
            {t.archiveWith(archived)}
          </Button>
        )}
      </div>

      <Modal opened={isCreating} onClose={createActions.close} title={t.newDeck}>
        <NewDeck
          label={t.createDeck}
          variant="filled"
          onCreated={({ id }) => navigate({ to: '/decks/$deckId', params: { deckId: String(id) } })}
        />
        <Divider my="lg" />
        <Button
          variant="default"
          fullWidth
          leftSection={<IconClipboardText size={17} />}
          onClick={() => {
            createActions.close()
            pasteActions.open()
          }}
        >
          {t.startWithList}
        </Button>
      </Modal>
      <NewDeckFromListModal opened={isPasting} onClose={pasteActions.close} />
      {edited && <EditDeck deck={edited} opened={isEditing} onClose={editActions.close} />}
    </AppFrame>
  )
}
