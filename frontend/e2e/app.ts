import { setTimeout as wait } from 'node:timers/promises'
import type { ImportStatus } from '../src/shared/api.ts'
import {
  type Binder,
  type BinderSettings,
  type Collection,
  type CollectionPatch,
  type Copy,
  type DatedCopy,
  type Entry,
  type EntryPage,
  type NewEntry,
  type Tag,
  type TagChange,
  UNSORTED,
} from '../src/shared/collections.ts'
import type { Deck, DeckChange, DeckDetail, NewDeck } from '../src/shared/decks.ts'
import type { ArtworkStatus } from '../src/shared/scan/api.ts'
import type { ScryfallCard } from './cards.ts'
import type { Program } from './program.ts'
import type { createScryfall } from './scryfall.ts'

type JobStatus = Pick<ImportStatus, 'state' | 'error'>

const PLAIN_COPY: Omit<Copy, 'cardId'> = {
  collectionId: UNSORTED,
  finish: 'nonfoil',
  language: 'en',
  condition: 'near_mint',
  quantity: 1,
}

export type App = ReturnType<typeof createApp>

/** The running program, with what the tests need to prepare and to check its data. */
export function createApp({ address, phoneAddress, stop }: Program, scryfall: ReturnType<typeof createScryfall>) {
  async function send<Answer>(method: string, path: string, body?: unknown): Promise<Answer> {
    const response = await fetch(address + path, {
      method,
      ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${method} ${path} answers with ${response.status}: ${text}`)
    return (text ? JSON.parse(text) : undefined) as Answer
  }

  async function runJob<Status extends JobStatus>(path: string): Promise<Status> {
    let status = await send<Status>('POST', path)
    while (status.state === 'running') {
      await wait(10)
      status = await send<Status>('GET', path)
    }
    if (status.error) throw new Error(`${path} failed: ${JSON.stringify(status.error)}`)
    return status
  }

  async function loadCards(updatedAt = new Date().toISOString()): Promise<void> {
    scryfall.updatedAt = updatedAt
    const { dataFrom } = await runJob<ImportStatus>('/api/import')
    if (dataFrom !== updatedAt) throw new Error(`The cards are from ${dataFrom} instead of ${updatedAt}.`)
  }

  const app = {
    address,
    phoneAddress,
    stop,
    stopProgram: stop,
    scryfall,
    loadCards,

    async addCards(cards: ScryfallCard[]) {
      scryfall.cards = [...scryfall.cards, ...cards]
      await loadCards()
    },
    async changeCards(change: (card: ScryfallCard) => ScryfallCard) {
      scryfall.cards = scryfall.cards.map(change)
      await loadCards()
    },
    /** Acts like the card update of that day. Cards that are left out keep their price. */
    async recordDay(day: string, prices: [ScryfallCard, ScryfallCard['prices']][] = []) {
      const changed = new Map(prices.map(([{ id }, price]) => [id, price]))
      scryfall.cards = scryfall.cards.map((card) => ({ ...card, prices: changed.get(card.id) ?? card.prices }))
      await loadCards(`${day}T10:00:00Z`)
    },
    readPictures: () => runJob<ArtworkStatus>('/api/scan/artworks'),

    async createCollection(name: string, patch?: CollectionPatch) {
      const { id } = await send<Collection>('POST', '/api/collections', { name })
      if (patch) await send('PATCH', `/api/collections/${id}`, patch)
      return id
    },
    deleteCollection: (id: number) => send('DELETE', `/api/collections/${id}?keepCards=false`),
    async setUpBinder(collection: number, change: Partial<BinderSettings>) {
      const {
        entries: _entries,
        sets: _sets,
        ...settings
      } = await send<Binder>('GET', `/api/collections/${collection}/binder`)
      await send('PUT', `/api/collections/${collection}/binder`, { ...settings, ...change })
    },
    /** The user's own collections. */
    async collections() {
      return (await send<Collection[]>('GET', '/api/collections')).filter(({ id }) => id > 0)
    },

    /** A name stands for its newest printing. */
    add(card: string | ScryfallCard, input: Partial<NewEntry> = {}) {
      const { id: cardId } = typeof card === 'string' ? newestPrinting(scryfall.cards, card) : card
      return send<Entry>('POST', '/api/entries', { cardId, ...input })
    },
    /** Sorted by the name of the card. */
    async entries() {
      return (await send<EntryPage>('GET', '/api/entries?sort=name&desc=false')).entries
    },
    async copies() {
      return sorted(await send<Copy[]>('GET', '/api/entries/copies'))
    },
    /** Only this tells when the cards were added. */
    async removeAll() {
      const copies = await send<Copy[]>('GET', '/api/entries/copies')
      return sorted(await send<DatedCopy[]>('POST', '/api/entries/remove', { copies }))
    },
    /** Adds the cards as if that had happened on different days long ago, in this order. */
    async addLongAgo(cards: [name: string, input?: Partial<NewEntry>][]) {
      const copies = cards.map(([name, input], index) => ({
        ...PLAIN_COPY,
        cardId: newestPrinting(scryfall.cards, name).id,
        ...input,
        addedAt: `2020-01-0${index + 1}T00:00:00.000Z`,
      }))
      await send('POST', '/api/entries/restore', { copies })
      return sorted(copies)
    },
    importList: (text: string) =>
      send('POST', '/api/entries/import', { text, to: null, folders: null, onlyMissing: true }),

    tags: () => send<Tag[]>('GET', '/api/tags'),
    changeTags: (changes: TagChange[]) => send('POST', '/api/tags/change', { changes }),

    async createDeck(deck: NewDeck) {
      return (await send<Deck>('POST', '/api/decks', deck)).id
    },
    deck: (id: number) => send<DeckDetail>('GET', `/api/decks/${id}`),
    changeDeck: (id: number, changes: DeckChange[]) => send('POST', `/api/decks/${id}/cards`, { changes }),
    replaceDeck: (id: number, text: string) => send('POST', `/api/decks/${id}/import`, { text, replace: true }),
  }
  return app
}

export function newestPrinting(cards: ScryfallCard[], name: string): ScryfallCard {
  const [newest] = cards
    .filter((card) => card.name === name)
    .sort((one, other) => other.released_at.localeCompare(one.released_at))
  if (!newest) throw new Error(`There is no card with the name ${name}.`)
  return newest
}

const sorted = <C extends Copy>(copies: C[]) =>
  copies.toSorted((one, other) => `${one.cardId} ${one.finish}`.localeCompare(`${other.cardId} ${other.finish}`))
