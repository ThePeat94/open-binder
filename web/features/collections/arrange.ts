import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { collectionName, FORMAT_LOCALE } from '../../format.ts'

export type CollectionSort = 'name' | 'value' | 'cards' | 'added'

const { compare } = new Intl.Collator(FORMAT_LOCALE, { numeric: true })

const ORDER: Record<CollectionSort, (a: Collection, b: Collection) => number> = {
  name: (a, b) => compare(a.name, b.name),
  value: (a, b) => b.value - a.value,
  cards: (a, b) => b.cards - a.cards,
  added: (a, b) => (b.lastAddedAt ?? '').localeCompare(a.lastAddedAt ?? ''),
}

/** First the unsorted cards, because they still need a place, then what is pinned. */
export function arrangeCollections(collections: Collection[], sort: CollectionSort, search: string): Collection[] {
  const wanted = search.trim().toLocaleLowerCase()
  const rank = ({ id, pinned }: Collection) => (id === UNSORTED ? 2 : Number(pinned))
  return collections
    .filter(({ id, cards }) => id !== UNSORTED || cards > 0)
    .filter((collection) => collectionName(collection).toLocaleLowerCase().includes(wanted))
    .toSorted((a, b) => rank(b) - rank(a) || ORDER[sort](a, b) || ORDER.name(a, b))
}
