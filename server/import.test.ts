import { gzipSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb } from './db.ts'
import { createImporter } from './import.ts'
import type { ScryfallCard } from './scryfall.ts'
import { sampleCards, scryfallCard } from './testing/cards.ts'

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
      fakeScryfall(jsonl([scryfallCard({ name: 'Alt' }), scryfallCard({ name: 'Bleibt' })])),
    ).run()
    const next = [scryfallCard({ name: 'Bleibt' }), scryfallCard({ name: 'Arena', games: ['arena'] })]
    await createImporter(db, fakeScryfall(jsonl(next), '2026-12-24T10:00:00Z')).run()
    expect(db.prepare('SELECT name FROM cards').all()).toEqual([{ name: 'Bleibt' }])
  })

  it('does not download the same data twice', async () => {
    const scryfall = fakeScryfall(jsonl(sampleCards()))
    const importer = createImporter(db, scryfall)
    await importer.run()
    await importer.run()
    expect(scryfall).toHaveBeenCalledTimes(3)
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
    expect(importer.status()).toMatchObject({ state: 'failed', error: 'Scryfall antwortet mit Status 503.' })
  })

  it('runs only once at a time', async () => {
    const scryfall = fakeScryfall(jsonl(sampleCards()))
    const importer = createImporter(db, scryfall)
    const first = importer.run()
    expect(importer.status().state).toBe('running')
    await Promise.all([first, importer.run()])
    expect(scryfall).toHaveBeenCalledTimes(2)
  })
})
