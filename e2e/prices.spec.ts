import type { DatabaseSync } from 'node:sqlite'
import { addEntry, createCollection } from '../server/collections.ts'
import { recordDay } from '../server/testing/prices.ts'
import { newEntrySchema } from '../shared/collections.ts'
import { expect, panel, test } from './fixtures.ts'

const printing = (db: DatabaseSync, set: string) =>
  db.prepare('SELECT id FROM cards WHERE set_code = ?').get(set) as { id: string }

function collect(db: DatabaseSync) {
  const { id: collectionId } = createCollection(db, 'Ordner')
  const [bolt, ring] = [printing(db, 'clu'), printing(db, 'blc')]
  for (const [card, quantity] of [[bolt, 2] as const, [ring, 1] as const]) {
    addEntry(db, newEntrySchema.parse({ cardId: card.id, collectionId, quantity }))
  }
  return { collectionId, bolt, ring }
}

async function recordMonth(db: DatabaseSync) {
  const { collectionId, bolt, ring } = collect(db)
  await recordDay(db, '2026-11-23', [
    [bolt, { eur: 2, eur_foil: 4 }],
    [ring, { eur: 30 }],
  ])
  await recordDay(db, '2026-12-16', [
    [bolt, { eur: 1, eur_foil: 5 }],
    [ring, { eur: 25 }],
  ])
  await recordDay(db, '2026-12-23', [
    [bolt, { eur: 1.5, eur_foil: 5.5 }],
    [ring, { eur: 20 }],
  ])
  return collectionId
}

test('shows how the price of a card has changed', async ({ page, db }) => {
  await recordMonth(db)
  await page.goto('/karten?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  const curve = panel(page).getByRole('slider', { name: 'Preisverlauf von Lightning Bolt' })
  await expect(curve).toHaveAttribute('aria-valuetext', /^23\. Dez\. 2026, Normal 1,50\s€, Foil 5,50\s€$/)
  await curve.press('ArrowLeft')
  await expect(curve).toHaveAttribute('aria-valuetext', /^16\. Dez\. 2026, Normal 1,00\s€, Foil 5,00\s€$/)
})
