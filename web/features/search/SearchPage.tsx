import {
  ActionIcon,
  AppShell,
  Box,
  Button,
  Group,
  Indicator,
  Loader,
  Select,
  Text,
  Tooltip,
  useMantineColorScheme,
} from '@mantine/core'
import { useDisclosure, useIntersection } from '@mantine/hooks'
import {
  IconAdjustmentsHorizontal,
  IconLayoutGrid,
  IconMoon,
  IconSortAscending,
  IconSortDescending,
  IconSun,
  IconTable,
} from '@tabler/icons-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import type { Sort } from '../../../shared/api.ts'
import { parseQuery } from '../../../shared/query.ts'
import { cardsQuery, useImport } from '../../api/queries.ts'
import { formatCards } from '../../format.ts'
import type { PageSearch } from '../../router.tsx'
import { useShortcuts } from '../../useShortcuts.ts'
import { CardPanel } from '../card/CardPanel.tsx'
import { ImportScreen } from '../import/ImportScreen.tsx'
import { CardGrid } from './CardGrid.tsx'
import { CardTable } from './CardTable.tsx'
import { FilterPanel } from './FilterPanel.tsx'
import { HelpModal } from './HelpModal.tsx'
import { QueryInput } from './QueryInput.tsx'
import classes from './SearchPage.module.css'
import { StatusBar } from './StatusBar.tsx'

const route = getRouteApi('/karten')
const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'cmc', label: 'Manawert' },
  { value: 'price', label: 'Preis' },
  { value: 'released', label: 'Erscheinungsdatum' },
]

export function SearchPage() {
  const { q, sort, desc, prints, view, card: selectedId } = route.useSearch()
  const navigate = route.useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [mobileFilters, mobileFilterActions] = useDisclosure(false)
  const [desktopFilters, desktopFilterActions] = useDisclosure(true)
  const [help, helpActions] = useDisclosure(false)
  const { colorScheme, toggleColorScheme } = useMantineColorScheme()

  const cardImport = useImport()
  const results = useInfiniteQuery(cardsQuery({ q, sort, desc, prints }))
  const cards = results.data?.pages.flatMap((page) => page.cards) ?? []
  const total = results.data?.pages[0]?.total ?? 0

  const update = (patch: Partial<PageSearch>, replace = true) =>
    void navigate({ search: (previous) => ({ ...previous, ...patch }), replace })
  const openCard = (id: string) => update({ card: id }, selectedId !== '')
  const closeCard = () => update({ card: '' })
  const toggleView = () => update({ view: view === 'grid' ? 'table' : 'grid' })

  const { ref: endRef, entry } = useIntersection({ rootMargin: '800px' })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = results
  const endVisible = entry?.isIntersecting ?? false
  useEffect(() => {
    if (endVisible && hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [endVisible, hasNextPage, isFetchingNextPage, fetchNextPage])

  const selectedIndex = cards.findIndex((card) => card.id === selectedId)
  const neighbor = (step: number) => {
    const next = selectedIndex >= 0 ? cards[selectedIndex + step] : undefined
    if (!next) return undefined
    return () => {
      openCard(next.id)
      document.querySelector(`[data-card="${next.id}"]`)?.scrollIntoView({ block: 'nearest' })
    }
  }

  useShortcuts({
    '/': () => inputRef.current?.focus(),
    f: desktopFilterActions.toggle,
    v: toggleView,
    '?': helpActions.open,
    ArrowLeft: () => neighbor(-1)?.(),
    ArrowRight: () => neighbor(1)?.(),
    Escape: closeCard,
  })

  const isEmpty = cardImport.status?.cards === 0
  const hasFilters = parseQuery(q).some((term) => term.kind !== 'name') || prints
  const list = { cards, selectedId, onSelect: openCard }
  const statusBar = <StatusBar status={cardImport.status} onUpdate={cardImport.start} onHelp={helpActions.open} />

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{
        width: 296,
        breakpoint: 'md',
        collapsed: { mobile: !mobileFilters || isEmpty, desktop: !desktopFilters || isEmpty },
      }}
      aside={{ width: 380, breakpoint: 'md', collapsed: { mobile: !selectedId, desktop: !selectedId } }}
      footer={{ height: { base: 0, md: 32 } }}
      padding="md"
      classNames={{
        header: classes.header,
        navbar: classes.panel,
        aside: classes.panel,
        footer: classes.footer,
      }}
    >
      <AppShell.Header>
        <Indicator hiddenFrom="md" disabled={!hasFilters} size={9} offset={6}>
          <ActionIcon
            aria-label="Filter"
            aria-expanded={mobileFilters}
            disabled={isEmpty}
            onClick={mobileFilterActions.toggle}
          >
            <IconAdjustmentsHorizontal size={22} />
          </ActionIcon>
        </Indicator>
        <Tooltip label="Filter (F)">
          <ActionIcon
            visibleFrom="md"
            aria-label="Filter ein- oder ausblenden"
            aria-expanded={desktopFilters}
            disabled={isEmpty}
            onClick={desktopFilterActions.toggle}
          >
            <IconAdjustmentsHorizontal size={22} />
          </ActionIcon>
        </Tooltip>
        <QueryInput inputRef={inputRef} value={q} onChange={(next) => update({ q: next })} />
        <Tooltip label={view === 'grid' ? 'Als Tabelle zeigen (V)' : 'Als Bilder zeigen (V)'}>
          <ActionIcon aria-label={view === 'grid' ? 'Als Tabelle zeigen' : 'Als Bilder zeigen'} onClick={toggleView}>
            {view === 'grid' ? <IconTable size={22} /> : <IconLayoutGrid size={22} />}
          </ActionIcon>
        </Tooltip>
        <Tooltip label={colorScheme === 'dark' ? 'Helles Design' : 'Dunkles Design'}>
          <ActionIcon
            visibleFrom="md"
            aria-label={colorScheme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
            onClick={toggleColorScheme}
          >
            {colorScheme === 'dark' ? <IconSun size={22} /> : <IconMoon size={22} />}
          </ActionIcon>
        </Tooltip>
      </AppShell.Header>

      <AppShell.Navbar aria-label="Filter">
        <FilterPanel
          query={q}
          onQueryChange={(next) => update(next ? { q: next } : { q: next, prints: false })}
          prints={prints}
          onPrintsChange={(next) => update({ prints: next })}
        />
        <Button hiddenFrom="md" mt="lg" onClick={mobileFilterActions.close}>
          {formatCards(total)} zeigen
        </Button>
        <Box hiddenFrom="md">{statusBar}</Box>
      </AppShell.Navbar>

      <AppShell.Main>
        {cardImport.status && isEmpty ? (
          <ImportScreen status={cardImport.status} onStart={cardImport.start} />
        ) : results.isError ? (
          <Text>
            Der Server antwortet nicht. Läuft <code>npm start</code> noch im Terminal?{' '}
            <Button variant="default" size="xs" onClick={() => void results.refetch()}>
              Noch einmal versuchen
            </Button>
          </Text>
        ) : (
          <>
            <Group justify="space-between" mb="md" wrap="nowrap">
              <Text aria-live="polite">{formatCards(total)}</Text>
              <Group gap={4} wrap="nowrap">
                <Select
                  aria-label="Sortieren nach"
                  size="xs"
                  w={170}
                  allowDeselect={false}
                  data={SORT_OPTIONS}
                  value={sort}
                  onChange={(value) => value && update({ sort: value as Sort })}
                />
                <ActionIcon
                  aria-label={desc ? 'Aufsteigend sortieren' : 'Absteigend sortieren'}
                  onClick={() => update({ desc: !desc })}
                >
                  {desc ? <IconSortDescending size={20} /> : <IconSortAscending size={20} />}
                </ActionIcon>
              </Group>
            </Group>
            {results.isSuccess && total === 0 && (
              <Text>Keine Karte passt zu dieser Suche. Entferne einen Filter oder prüfe die Schreibweise.</Text>
            )}
            {view === 'grid' ? (
              <CardGrid {...list} />
            ) : (
              <CardTable
                {...list}
                sort={sort}
                desc={desc}
                onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
              />
            )}
            <div ref={endRef} className={classes.end}>
              {(results.isLoading || isFetchingNextPage) && <Loader size="sm" />}
            </div>
          </>
        )}
      </AppShell.Main>

      <AppShell.Aside>
        {selectedId && (
          <CardPanel
            id={selectedId}
            onClose={closeCard}
            onSelect={openCard}
            onPrevious={neighbor(-1)}
            onNext={neighbor(1)}
          />
        )}
      </AppShell.Aside>

      <AppShell.Footer visibleFrom="md">{statusBar}</AppShell.Footer>
      <HelpModal opened={help} onClose={helpActions.close} />
    </AppShell>
  )
}
