import { expect, it } from 'vitest'
import { openDb } from './db.ts'
import { saveSets } from './releases.ts'

it('puts every set into the release of its topmost parent', () => {
  const db = openDb(':memory:')
  saveSets(db, [
    { code: 'tfrc', name: 'Reality Fracture Commander Tokens', released_at: '2026-10-02', parent_set_code: 'frc' },
    { code: 'frc', name: 'Reality Fracture Commander', released_at: '2026-10-02', parent_set_code: 'fra' },
    { code: 'fra', name: 'Reality Fracture', released_at: '2026-10-02' },
    { code: 'pxyz', name: 'Promos of an unknown set', parent_set_code: 'xyz' },
  ])
  expect(db.prepare('SELECT code, release_code FROM sets').all()).toEqual([
    { code: 'tfrc', release_code: 'fra' },
    { code: 'frc', release_code: 'fra' },
    { code: 'fra', release_code: 'fra' },
    { code: 'pxyz', release_code: 'pxyz' },
  ])
})
