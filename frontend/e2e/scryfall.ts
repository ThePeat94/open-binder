import type { ScryfallCard } from './cards.ts'

const FILE = 'https://data.scryfall.io/cards.jsonl'

/** Scryfall as if there were only these cards. */
export function createScryfall(cards: ScryfallCard[]) {
  const listSets = () => {
    const sets = scryfall.cards.map(({ set, set_name, released_at }) => {
      return { code: set, name: set_name, released_at, parent_set_code: scryfall.parentSets[set] }
    })
    return [...new Map(sets.map((set) => [set.code, set])).values()]
  }
  const scryfall = {
    cards,
    /** For sets that belong to another one, by their codes. */
    parentSets: {} as Record<string, string>,
    updatedAt: new Date().toISOString(),
    send: (file: string) => new Response(file),
    answer: (async (url) => {
      const file = scryfall.cards.map((card) => JSON.stringify(card)).join('\n')
      if (String(url) === FILE) return scryfall.send(file)
      if (String(url).endsWith('/sets')) return Response.json({ data: listSets() })
      return Response.json({
        updated_at: scryfall.updatedAt,
        jsonl_download_uri: FILE,
        compressed_size: Buffer.byteLength(file),
      })
    }) as typeof fetch,
  }
  return scryfall
}
