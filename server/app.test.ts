import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

it.each(['sort=color', 'limit=5000', 'offset=-1', 'desc=maybe'])('rejects %s', async (query) => {
  const { app } = setup()
  expect((await app.inject(`/api/cards?${query}`)).statusCode).toBe(400)
})

it.each(['movers?days=8', 'movers?min=-1', 'value?collection=x'])('rejects prices/%s', async (path) => {
  const { app } = setup()
  expect((await app.inject(`/api/prices/${path}`)).statusCode).toBe(400)
})

it('compares prices over a week unless asked otherwise', async () => {
  const { app } = setup()
  expect((await app.inject('/api/prices/movers')).json()).toEqual({ from: null, to: null, gains: [], losses: [] })
  expect((await app.inject('/api/prices/movers?days=90&by=amount&min=0.5')).statusCode).toBe(200)
})

it('tells the backfill needs card data first', async () => {
  const { app } = setup()
  expect((await app.inject({ method: 'POST', url: '/api/prices/backfill' })).statusCode).toBe(202)
  expect((await app.inject('/api/prices/backfill')).json()).toMatchObject({
    state: 'failed',
    error: { id: 'loadCardsFirst' },
  })
})

it('answers 404 for an unknown card', async () => {
  const { app } = setup()
  expect((await app.inject('/api/cards/nope')).statusCode).toBe(404)
})

it('renames and deletes a tag whatever characters it has', async () => {
  const { app } = setup()
  const [card] = (await app.inject('/api/cards?q=bolt')).json().cards
  const changes = [{ tag: 'Ja/Nein? 50 %', isSet: true, cardIds: [card.id] }]
  await app.inject({ method: 'POST', url: '/api/tags/change', payload: { changes } })
  const url = (name: string) => `/api/tags/${encodeURIComponent(name)}`
  const rename = { method: 'PATCH', url: url('Ja/Nein? 50 %'), payload: { name: ' 1/2 #1 ' } } as const
  expect((await app.inject(rename)).statusCode).toBe(204)
  expect((await app.inject('/api/tags')).json()).toEqual([{ name: '1/2 #1', cards: 0, missing: 1 }])
  expect((await app.inject(rename)).json()).toMatchObject({ error: { id: 'tagGone' } })
  expect((await app.inject({ method: 'DELETE', url: url('1/2 #1') })).statusCode).toBe(204)
  expect((await app.inject('/api/tags')).json()).toEqual([])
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

it('lets browsers keep the files whose name changes with their content, but not the page', async () => {
  const webRoot = mkdtempSync(join(tmpdir(), 'web-'))
  mkdirSync(join(webRoot, 'assets'))
  writeFileSync(join(webRoot, 'index.html'), '<title>Deck Tracker</title>')
  writeFileSync(join(webRoot, 'assets', 'index-abc.js'), '')
  const app = buildApp({ db: openDb(':memory:'), webRoot })
  const cacheOf = async (path: string) => (await app.inject(path)).headers['cache-control']
  expect(await cacheOf('/assets/index-abc.js')).toContain('immutable')
  expect(await cacheOf('/')).toBe('public, max-age=0')
  expect(await cacheOf('/decks')).toBe('public, max-age=0')
  expect(await cacheOf('/assets/gone.js')).toBe('public, max-age=0')
  rmSync(webRoot, { recursive: true })
})
