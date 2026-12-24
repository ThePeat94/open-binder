import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lacksIllustrations, openDb, setMeta } from './db.ts'
import { createImporter } from './import.ts'
import { type PriceChange, toDay, unpackPrices } from './priceSeries.ts'
import type { ScryfallCard } from './scryfall.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

const jsonl = (cards: ScryfallCard[]) => cards.map((card) => JSON.stringify(card)).join('\n')

function fakeScryfall(body: Uint8Array | string, updatedAt = '2026-12-23T10:00:00Z', status = 200) {
  return vi.fn(async (url: string | URL | Request) => {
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
    await importer.run()
    expect(scryfall).toHaveBeenCalledTimes(3)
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
    expect(scryfall).toHaveBeenCalledTimes(2)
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
    setMeta(db, 'cards_updated_at', '2026-12-24T01:00:00Z')
    const scryfall = fakeScryfall('')
    await createImporter(db, scryfall).refresh()
    expect(recordedDays()).toBe(1)
    expect(scryfall).not.toHaveBeenCalled()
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
    expect(nextDay).toHaveBeenCalledTimes(2)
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
    expect(scryfall).toHaveBeenCalledTimes(2)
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
    expect(scryfall).toHaveBeenCalledTimes(2)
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
