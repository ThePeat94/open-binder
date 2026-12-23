import { expect, it, vi } from 'vitest'
import { buildApp } from './app.ts'
import { openDb } from './db.ts'
import type { Importer } from './import.ts'
import { insertCards, sampleCards } from './testing/cards.ts'

function setup() {
  const db = openDb(':memory:')
  insertCards(db, sampleCards())
  const importer: Importer = {
    status: () => ({ state: 'idle', percent: 0, error: null, cards: 7, dataFrom: null }),
    run: vi.fn(async () => {}),
    refresh: async () => {},
  }
  return { app: buildApp({ db, importer }), importer }
}

it('searches with query, sorting and paging from the URL', async () => {
  const { app } = setup()
  const response = await app.inject('/api/cards?q=c%3Ar&sort=price&desc=true&limit=1')
  expect(response.json()).toMatchObject({ total: 2, cards: [{ name: 'Lightning Bolt' }] })
})

it.each(['sort=color', 'limit=5000', 'offset=-1', 'desc=vielleicht'])('rejects %s', async (query) => {
  const { app } = setup()
  expect((await app.inject(`/api/cards?${query}`)).statusCode).toBe(400)
})

it('answers 404 for an unknown card', async () => {
  const { app } = setup()
  expect((await app.inject('/api/cards/nope')).statusCode).toBe(404)
})

it('starts an import, but not for other websites', async () => {
  const { app, importer } = setup()
  const foreign = await app.inject({ method: 'POST', url: '/api/import', headers: { 'sec-fetch-site': 'cross-site' } })
  expect(foreign.statusCode).toBe(403)
  expect(importer.run).not.toHaveBeenCalled()
  const own = await app.inject({ method: 'POST', url: '/api/import', headers: { 'sec-fetch-site': 'same-origin' } })
  expect(own.statusCode).toBe(202)
  expect(importer.run).toHaveBeenCalledOnce()
})
