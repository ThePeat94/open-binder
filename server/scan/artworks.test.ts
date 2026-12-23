import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app.ts'
import { openDb } from '../db.ts'
import { insertCards } from '../testing/cards.ts'
import { cardWithPicture, fakePictures, thumb } from '../testing/pictures.ts'
import { createArtworkIndex } from './artworks.ts'

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
})

describe('createArtworkIndex', () => {
  it('loads every picture once, also when several printings share it', async () => {
    insertCards(db, [
      cardWithPicture(1, { name: 'Bolt', released_at: '2010-01-01' }),
      cardWithPicture(1, { name: 'Bolt', released_at: '2020-01-01' }),
      cardWithPicture(1, { name: 'Bolt', frame: '1997' }),
      cardWithPicture(2, { name: 'Ring' }),
      cardWithPicture(3, { name: 'Ohne Bild', image_status: 'placeholder' }),
    ])
    const fetchImpl = fakePictures()
    const index = createArtworkIndex(db, fetchImpl)
    expect(index.status()).toMatchObject({ state: 'idle', artworks: 3, hashed: 0, needsCardData: false })
    await index.run()
    expect(index.status()).toMatchObject({ state: 'idle', percent: 100, artworks: 3, hashed: 3, skipped: 0 })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    await index.run()
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('goes on after a broken picture and tries it again in the next run', async () => {
    insertCards(db, [cardWithPicture(1), cardWithPicture(2), cardWithPicture(3)])
    const broken: Record<string, number> = { [thumb(2)]: 404 }
    const index = createArtworkIndex(db, fakePictures(broken), 0)
    await index.run()
    expect(index.status()).toMatchObject({ state: 'idle', hashed: 2, skipped: 1 })
    delete broken[thumb(2)]
    await index.run()
    expect(index.status()).toMatchObject({ hashed: 3, skipped: 0 })
  })

  it('stops when nothing can be loaded', async () => {
    insertCards(
      db,
      Array.from({ length: 60 }, (_, seed) => cardWithPicture(seed)),
    )
    const offline = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })
    const index = createArtworkIndex(db, offline)
    await index.run()
    expect(index.status()).toMatchObject({
      state: 'failed',
      hashed: 0,
      error: 'Die Bilder lassen sich gerade nicht laden. Prüfe die Internetverbindung.',
    })
    expect(offline.mock.calls.length).toBeLessThan(40)
  })

  it('goes on after a restart and with new cards, but only once the user has started it', async () => {
    insertCards(db, [cardWithPicture(1)])
    const fetchImpl = fakePictures({ [thumb(3)]: 404 })
    await createArtworkIndex(db, fetchImpl).resume()
    expect(fetchImpl).not.toHaveBeenCalled()
    await createArtworkIndex(db, fetchImpl).run()

    insertCards(db, [cardWithPicture(2), cardWithPicture(3)])
    const restarted = createArtworkIndex(db, fetchImpl)
    await restarted.resume()
    expect(restarted.status()).toMatchObject({ hashed: 2, skipped: 1 })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    await restarted.resume()
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('begins with the newest cards', async () => {
    const years = [2003, 2024, 1994]
    insertCards(
      db,
      years.map((year) => cardWithPicture(year, { released_at: `${year}-01-01` })),
    )
    const fetchImpl = fakePictures()
    await createArtworkIndex(db, fetchImpl).run()
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([thumb(2024), thumb(2003), thumb(1994)])
  })

  it.each([
    'http://cards.scryfall.io/thumb/1.webp',
    'https://cards.scryfall.io.example.com/thumb/1.webp',
    'https://localhost/thumb/1.webp',
  ])('never loads from %s', async (url) => {
    insertCards(db, [cardWithPicture(1, { image_uris: { thumb: url } })])
    const fetchImpl = fakePictures()
    const index = createArtworkIndex(db, fetchImpl)
    await index.run()
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(index.status()).toMatchObject({ hashed: 0, skipped: 1 })
  })
})

it('asks for new card data when the cards have no pictures yet', async () => {
  insertCards(db, [cardWithPicture(1)])
  db.exec('UPDATE cards SET illustration_id = NULL, look = NULL, image_thumb = NULL')
  const app = buildApp({ db })
  expect((await app.inject('/api/scan/artworks')).json()).toMatchObject({ needsCardData: true, artworks: 0 })
  const start = await app.inject({ method: 'POST', url: '/api/scan/artworks' })
  expect(start.statusCode).toBe(409)
  expect(start.json()).toEqual({ message: 'Aktualisiere zuerst einmal die Kartendaten.' })
})
