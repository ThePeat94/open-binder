import type { DatabaseSync } from 'node:sqlite'
import type { Cover } from '../shared/api.ts'
import { UserError } from './errors.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'

export function coverReader(db: DatabaseSync): (cardId: string | null | undefined) => Cover | null {
  const read = db.prepare('SELECT id, name, artist, image_front, image_grid, colors FROM cards WHERE id = ?')
  return (cardId) => {
    if (!cardId) return null
    const card = read.get(cardId) as CardRow
    const { id, name, artist, image_front, image_grid, colors } = card
    return { cardId: id, name, artist, image: image_front ?? image_grid, colors: colorsFromMask(colors) }
  }
}

export function assertCoverExists(db: DatabaseSync, cardId: string | null | undefined): void {
  if (cardId && !db.prepare('SELECT 1 FROM cards WHERE id = ?').get(cardId)) {
    throw new UserError({ id: 'unknownCard' }, 404)
  }
}
