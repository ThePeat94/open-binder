import { useInfiniteQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { cardsQuery } from '../../api/cards.ts'
import type { Format } from '../../shared/api.ts'
import type { DeckDetail } from '../../shared/decks.ts'
import { joinQueries } from '../../shared/query.ts'
import { commanderQuery, fitQuery } from './fitQuery.ts'

const route = getRouteApi('/decks/$deckId')
type Url = ReturnType<typeof route.useSearch>

export const commanderSearch = (format: Format | null) =>
  ({ tab: 'search', q: commanderQuery(format), to: 'commander', all: false }) as const
/** Also closes the card, because going back from it would lead to the search for a commander again. */
export const COMMANDER_FOUND = { q: '', to: 'main', card: '' } as const

/** Changing the tab adds a step to the history, so the back button leads from the search to the deck. */
export function useDeckUrl(): Url & { update: (patch: Partial<Url>) => void } {
  const url = route.useSearch()
  const navigate = route.useNavigate()
  const update = (patch: Partial<Url>) => {
    const isNewTab = patch.tab !== undefined && patch.tab !== url.tab
    void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: !isNewTab })
  }
  return { ...url, update }
}

export function useDeckSearch(deck: DeckDetail | undefined) {
  const { tab, q, sort, desc, all, to } = useDeckUrl()
  const fit = deck ? fitQuery(deck, to) : ''
  const results = useInfiniteQuery({
    ...cardsQuery({ q: all ? q : joinQueries(fit, q), sort, desc, prints: false, deck: deck?.id }),
    enabled: deck !== undefined && tab === 'search',
  })
  const cards = results.data?.pages.flatMap((page) => page.cards) ?? []
  return { fit, results, cards, total: results.data?.pages[0]?.total ?? 0 }
}
