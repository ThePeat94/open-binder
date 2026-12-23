import { join } from 'node:path'
import { buildApp } from '../server/app.ts'
import { openDb } from '../server/db.ts'
import { insertCards, sampleCards, scryfallCard } from '../server/testing/cards.ts'
import type { ImportStatus } from '../shared/api.ts'

const webRoot = join(import.meta.dirname, '..', 'dist')

const filled = openDb(':memory:')
insertCards(filled, [
  ...sampleCards(),
  ...Array.from({ length: 90 }, (_, index) =>
    scryfallCard({
      name: `Zombie ${String(index).padStart(2, '0')}`,
      type_line: 'Creature — Zombie',
      prices: { eur: '0.05' },
    }),
  ),
])
await buildApp({ db: filled, webRoot }).listen({ port: 4611 })

for (const port of [4612, 4613]) {
  const db = openDb(':memory:')
  const status: ImportStatus = { state: 'idle', percent: 0, error: null, cards: 0, dataFrom: null }
  const importer = {
    status: () => status,
    run: async () => {
      Object.assign(status, { state: 'running', percent: 40 })
      setTimeout(() => {
        insertCards(db, sampleCards())
        Object.assign(status, { state: 'idle', percent: 99, cards: 7, dataFrom: '2026-12-23T10:00:00Z' })
      }, 1500)
    },
  }
  await buildApp({ db, importer, webRoot }).listen({ port })
}
