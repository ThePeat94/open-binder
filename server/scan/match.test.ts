import { beforeEach, describe, expect, it } from 'vitest'
import { newEntrySchema } from '../../shared/collections.ts'
import type { ScanCandidate } from '../../shared/scan/api.ts'
import { buildApp } from '../app.ts'
import { addEntry } from '../collections.ts'
import { openDb } from '../db.ts'
import type { ScryfallCard } from '../scryfall.ts'
import { insertCards } from '../testing/cards.ts'
import { cardWithPicture, fakePictures, photoHash, thumb } from '../testing/pictures.ts'
import { createArtworkIndex } from './artworks.ts'

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
})

describe('/api/scan', () => {
  async function scan(cards: ScryfallCard[], seed: number, ownsFirst = false) {
    insertCards(db, cards)
    if (ownsFirst) addEntry(db, newEntrySchema.parse({ cardId: cards[0]?.id, quantity: 3 }))
    const artworks = createArtworkIndex(db, fakePictures())
    await artworks.run()
    const app = buildApp({ db, artworks })
    const response = await app.inject({
      method: 'POST',
      url: '/api/scan',
      payload: { hashes: [await photoHash(999), await photoHash(seed)] },
    })
    return response.json()
  }

  it('recognises the picture and lists its printings, the matching frame first', async () => {
    const result = await scan(
      [
        cardWithPicture(1, { name: 'Bolt', set: 'new', released_at: '2020-01-01', prices: { eur: '1.50' } }),
        cardWithPicture(1, { name: 'Bolt', set: 'old', frame: '1997', image_uris: { thumb: thumb(5) } }),
        cardWithPicture(2, { name: 'Ring' }),
      ],
      1,
      true,
    )
    expect(result).toMatchObject({
      confidence: 'sure',
      candidates: [
        {
          name: 'Bolt',
          hash: 1,
          printings: [
            { setCode: 'new', sameLook: true, owned: 3, prices: { nonfoil: 1.5, foil: null, etched: null } },
            { setCode: 'old', sameLook: false, owned: 0 },
          ],
        },
      ],
    })
  })

  it('does not decide between two cards with the same picture', async () => {
    const twin = cardWithPicture(4, { name: 'Zwilling', image_uris: { thumb: thumb(1) } })
    const result = await scan([cardWithPicture(1, { name: 'Bolt' }), twin], 1)
    expect(result.confidence).toBe('unsure')
    expect(result.candidates.map(({ name }: { name: string }) => name).sort()).toEqual(['Bolt', 'Zwilling'])
  })

  it('tells cards apart that share the same illustration', async () => {
    const result = await scan([cardWithPicture(1, { name: 'Bolt' }), cardWithPicture(1, { name: 'Zwilling' })], 1)
    expect(result.confidence).toBe('unsure')
    expect(result.candidates.map(({ name, printings }: ScanCandidate) => [name, printings.length]).sort()).toEqual([
      ['Bolt', 1],
      ['Zwilling', 1],
    ])
  })

  it('prefers the real card to an art card with its picture', async () => {
    const artCard = cardWithPicture(1, { name: 'Bolt // Bolt', layout: 'art_series', released_at: '2025-01-01' })
    const result = await scan([artCard, cardWithPicture(1, { name: 'Bolt' })], 1)
    expect(result).toMatchObject({
      confidence: 'sure',
      candidates: [{ name: 'Bolt', printings: [{ sameLook: true }] }],
    })
  })

  it('finds nothing for an unknown picture', async () => {
    expect(await scan([cardWithPicture(1), cardWithPicture(2)], 3)).toEqual({ confidence: 'none', candidates: [] })
  })

  it('rejects anything that is not a hash', async () => {
    const response = await buildApp({ db }).inject({ method: 'POST', url: '/api/scan', payload: { hashes: ['abc'] } })
    expect(response.statusCode).toBe(400)
  })
})
