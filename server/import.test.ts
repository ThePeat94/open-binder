import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lacksCardData, lacksIllustrations, openDb, setMeta } from './db.ts'
import { createImporter } from './import.ts'
import { type PriceChange, toDay, unpackPrices } from './priceSeries.ts'
import { saveSets } from './releases.ts'
import type { ScryfallCard } from './scryfall.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

const SETS = [
  { code: 'blb', name: 'Bloomburrow', released_at: '2024-08-02' },
  { code: 'blc', name: 'Bloomburrow Commander', released_at: '2024-08-02', parent_set_code: 'blb' },
]

const jsonl = (cards: ScryfallCard[]) => cards.map((card) => JSON.stringify(card)).join('\n')

function fakeScryfall(body: Uint8Array | string, updatedAt = '2026-12-23T10:00:00Z', status = 200, sets = SETS) {
  return vi.fn(async (url: string | URL | Request) => {
    if (String(url) === 'https://api.scryfall.com/sets') return Response.json({ object: 'list', data: sets })
    if (String(url).startsWith('https://api.scryfall.com/bulk-data/')) {
      return Response.json({
        updated_at: updatedAt,
        jsonl_download_uri: 'https://data.scryfall.io/default-cards.jsonl.gz',
        compressed_size: body.length,
      })
    }
    return new Response(body as BodyInit, { status })
  })
}

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
})

const savedSets = () => db.prepare('SELECT code, release_code AS release FROM sets ORDER BY code').all()

function priceHistory(name: string): PriceChange[] {
  const row = db.prepare('SELECT nonfoil FROM price_history JOIN cards ON id = card_id WHERE name = ?').get(name) as {
    nonfoil: Uint8Array | null
  }
  return unpackPrices(row.nonfoil)
}

describe('createImporter', () => {
  it.each([
    ['a gzip file', gzipSync(jsonl(sampleCards()))],
    ['an already unpacked stream', jsonl(sampleCards())],
  ])('imports %s', async (_label, body) => {
    const importer = createImporter(db, fakeScryfall(body))
    await importer.run()
    expect(importer.status()).toEqual({
      state: 'idle',
      percent: 99,
      error: null,
      cards: 7,
      dataFrom: '2026-12-23T10:00:00Z',
    })
  })

  it('skips digital-only cards and replaces cards that no longer exist', async () => {
    await createImporter(
      db,
      fakeScryfall(jsonl([scryfallCard({ name: 'Old' }), scryfallCard({ name: 'Stays' })])),
    ).run()
    const next = [scryfallCard({ name: 'Stays' }), scryfallCard({ name: 'Arena', games: ['arena'] })]
    await createImporter(db, fakeScryfall(jsonl(next), '2026-12-24T10:00:00Z')).run()
    expect(db.prepare('SELECT name FROM cards').all()).toEqual([{ name: 'Stays' }])
  })

  it('does not download the same data twice', async () => {
    const scryfall = fakeScryfall(jsonl(sampleCards()))
    const importer = createImporter(db, scryfall)
    await importer.run()
    expect(scryfall).toHaveBeenCalledTimes(3)
    await importer.run()
    expect(scryfall).toHaveBeenCalledTimes(4)
  })

  it('loads the same data again when some cards lack their illustrations', async () => {
    const importer = createImporter(db, fakeScryfall(jsonl(sampleCards())))
    await importer.run()
    db.exec("UPDATE cards SET illustration_id = NULL WHERE name = 'Sol Ring'")
    await importer.run()
    expect(lacksIllustrations(db)).toBe(false)
  })

  it('keeps the old cards when the download is cut off', async () => {
    await createImporter(db, fakeScryfall(jsonl(sampleCards()))).run()
    const packed = gzipSync(jsonl(sampleCards()))
    const importer = createImporter(db, fakeScryfall(packed.subarray(0, packed.length / 2), '2026-12-24T10:00:00Z'))
    await importer.run()
    expect(importer.status()).toMatchObject({ state: 'failed', cards: 7, dataFrom: '2026-12-23T10:00:00Z' })
  })

  it('reports an error status from Scryfall', async () => {
    const importer = createImporter(db, fakeScryfall('', undefined, 503))
    await importer.run()
    expect(importer.status()).toMatchObject({
      state: 'failed',
      error: { id: 'serviceStatus', service: 'Scryfall', status: 503 },
    })
  })

  it('runs only once at a time', async () => {
    const scryfall = fakeScryfall(jsonl(sampleCards()))
    const importer = createImporter(db, scryfall)
    const first = importer.run()
    expect(importer.status().state).toBe('running')
    await Promise.all([first, importer.run()])
    expect(scryfall).toHaveBeenCalledTimes(3)
  })

  it('knows which sets belong together after every update', async () => {
    await createImporter(db, fakeScryfall(jsonl(sampleCards()))).run()
    expect(savedSets()).toEqual([
      { code: 'blb', release: 'blb' },
      { code: 'blc', release: 'blb' },
    ])
    const next = [{ code: 'fra', name: 'Reality Fracture', released_at: '2026-10-02' }]
    await createImporter(db, fakeScryfall(jsonl(sampleCards()), '2026-12-24T10:00:00Z', 200, next)).run()
    expect(savedSets()).toEqual([{ code: 'fra', release: 'fra' }])
  })

  it('updates the cards and keeps the sets when only the list of the sets fails', async () => {
    await createImporter(db, fakeScryfall(jsonl(sampleCards()))).run()
    const circle = [
      { code: 'a', name: 'A', released_at: '2026-01-01', parent_set_code: 'b' },
      { code: 'b', name: 'B', released_at: '2026-01-01', parent_set_code: 'a' },
    ]
    const importer = createImporter(db, fakeScryfall(jsonl(sampleCards()), '2026-12-24T10:00:00Z', 200, circle))
    await importer.run()
    expect(importer.status()).toMatchObject({ state: 'idle', error: null, dataFrom: '2026-12-24T10:00:00Z' })
    expect(savedSets()).toHaveLength(2)
    expect(savedSets()).toContainEqual({ code: 'blc', release: 'blb' })
  })

  it('records the prices of each day and keeps them over the next imports', async () => {
    const [bolt, ring] = [scryfallCard({ name: 'Bolt' }), scryfallCard({ name: 'Ring' })]
    const importDay = (updatedAt: string, boltPrice: string | null, ringPrice: string) => {
      const cards = [
        { ...bolt, prices: { eur: boltPrice } },
        { ...ring, prices: { eur: ringPrice } },
      ]
      return createImporter(db, fakeScryfall(jsonl(cards), updatedAt)).run()
    }
    await importDay('2026-12-23T10:00:00Z', '1.00', '2.00')
    await importDay('2026-12-23T22:00:00Z', '1.10', '2.00')
    await importDay('2026-12-25T10:00:00Z', null, '2.00')

    const [first, last] = [toDay('2026-12-23'), toDay('2026-12-25')]
    expect(priceHistory('Bolt')).toEqual([
      { day: first, cents: 110 },
      { day: last, cents: null },
    ])
    expect(priceHistory('Ring')).toEqual([{ day: first, cents: 200 }])
    expect(db.prepare('SELECT day FROM price_days').all()).toEqual([{ day: first }, { day: last }])
  })
})

describe('refresh', () => {
  const recordedDays = () => db.prepare('SELECT day FROM price_days').all().length

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('leaves the first download to the user', async () => {
    const scryfall = fakeScryfall(jsonl(sampleCards()))
    await createImporter(db, scryfall).refresh()
    expect(scryfall).not.toHaveBeenCalled()
  })

  it('records the prices of existing cards without a download', async () => {
    insertCards(db, sampleCards())
    saveSets(db, SETS)
    setMeta(db, 'cards_updated_at', '2026-12-24T01:00:00Z')
    const scryfall = fakeScryfall('')
    await createImporter(db, scryfall).refresh()
    expect(recordedDays()).toBe(1)
    expect(scryfall).not.toHaveBeenCalled()
  })

  it('fetches only the missing list of the sets when the cards are from today', async () => {
    insertCards(db, sampleCards())
    setMeta(db, 'cards_updated_at', '2026-12-24T01:00:00Z')
    const scryfall = fakeScryfall('')
    const importer = createImporter(db, scryfall)
    await importer.refresh()
    await importer.refresh()
    expect(savedSets()).toHaveLength(2)
    expect(scryfall.mock.calls.map(([url]) => url)).toEqual(['https://api.scryfall.com/sets'])
  })

  it('downloads new data once a day', async () => {
    const cards = jsonl(sampleCards())
    await createImporter(db, fakeScryfall(cards, '2026-12-23T10:00:00Z')).run()
    const sameDay = fakeScryfall(cards, '2026-12-23T22:00:00Z')
    await createImporter(db, sameDay).refresh()
    expect(sameDay).toHaveBeenCalledOnce()

    const nextDay = fakeScryfall(cards, '2026-12-24T07:00:00Z')
    const importer = createImporter(db, nextDay)
    await Promise.all([importer.refresh(), importer.refresh()])
    await importer.refresh()
    expect(nextDay).toHaveBeenCalledTimes(3)
    expect(recordedDays()).toBe(2)
  })

  it('downloads the data of today again while cards lack their illustrations', async () => {
    const cards = jsonl(sampleCards())
    await createImporter(db, fakeScryfall(cards, '2026-12-24T07:00:00Z')).run()
    db.exec('UPDATE cards SET illustration_id = NULL, look = NULL, image_thumb = NULL')
    const scryfall = fakeScryfall(cards, '2026-12-24T07:00:00Z')
    const importer = createImporter(db, scryfall)
    await importer.refresh()
    expect(lacksIllustrations(db)).toBe(false)
    await importer.refresh()
    expect(scryfall).toHaveBeenCalledTimes(3)
  })

  it('downloads the data of today once more when an update of the app needs more of it', async () => {
    const cards = jsonl([scryfallCard({ flavor_name: 'Newfound Adventure' })])
    insertCards(db, [scryfallCard()])
    setMeta(db, 'cards_updated_at', '2026-12-24T07:00:00Z')
    setMeta(db, 'cards_incomplete', 'yes')
    const scryfall = fakeScryfall(cards, '2026-12-24T07:00:00Z')
    const importer = createImporter(db, scryfall)
    await importer.refresh()
    expect(db.prepare('SELECT flavor_name AS name FROM cards').all()).toEqual([{ name: 'Newfound Adventure' }])
    await importer.refresh()
    expect(scryfall).toHaveBeenCalledTimes(3)
  })

  it('tries that again after a failed download', async () => {
    insertCards(db, sampleCards())
    setMeta(db, 'cards_updated_at', '2026-12-24T07:00:00Z')
    setMeta(db, 'cards_incomplete', 'yes')
    await createImporter(db, fakeScryfall('', '2026-12-24T07:00:00Z', 503)).refresh()
    expect(lacksCardData(db)).toBe(true)
  })

  it('does not wait for the illustration of an owned card that Scryfall has dropped', async () => {
    insertCards(db, [scryfallCard({ id: 'dropped' })])
    db.exec("INSERT INTO collections (name) VALUES ('Box'); UPDATE cards SET illustration_id = NULL")
    db.exec(`INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
      VALUES (1, 'dropped', 'nonfoil', 'en', 'NM', 1)`)
    const scryfall = fakeScryfall(jsonl(sampleCards()), '2026-12-24T07:00:00Z')
    const importer = createImporter(db, scryfall)
    await importer.run()
    await importer.refresh()
    expect(scryfall).toHaveBeenCalledTimes(3)
  })

  it('stays silent when offline, but not when the user starts the update', async () => {
    insertCards(db, sampleCards())
    setMeta(db, 'cards_updated_at', '2026-12-23T10:00:00Z')
    const offline = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })
    const importer = createImporter(db, offline)
    await importer.refresh()
    expect(importer.status()).toMatchObject({ state: 'idle', error: null })
    await importer.run()
    expect(importer.status().error).toEqual({ id: 'serviceUnreachable', service: 'Scryfall' })
  })
})
