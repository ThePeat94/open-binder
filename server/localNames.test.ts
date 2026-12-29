import { describe, expect, it } from 'vitest'
import { openDb } from './db.ts'
import { createLocalNames } from './localNames.ts'
import { insertCards, scryfallCard } from './testing/cards.ts'

/** Answers like Scryfall, but only with the given paths. */
function setup(answers: Record<string, unknown>) {
  const db = openDb(':memory:')
  insertCards(db, [
    scryfallCard({ id: 'farseek', oracle_id: 'o1', name: 'Farseek', set: 'm13', collector_number: '170' }),
  ])
  const asked: string[] = []
  const names = createLocalNames(
    db,
    async (url) => {
      const path = decodeURIComponent(String(url).replace('https://api.scryfall.com', '')).replaceAll('+', ' ')
      asked.push(path)
      const answer = answers[path]
      if (answer instanceof Error) throw answer
      return answer ? Response.json(answer) : Response.json({}, { status: 404 })
    },
    0,
  )
  return { db, names, asked }
}

const SEARCH = '/cards/search?q=oracleid:o1 lang:de&unique=prints'

describe('the name of a card in another language', () => {
  it('is asked for once and then kept', async () => {
    const { names, asked } = setup({ '/cards/m13/170/de': { printed_name: 'Weitsicht' } })
    expect(await Promise.all([names.find('farseek', 'de'), names.find('farseek', 'de')])).toEqual([
      'Weitsicht',
      'Weitsicht',
    ])
    expect(await names.find('farseek', 'de')).toBe('Weitsicht')
    expect(asked).toEqual(['/cards/m13/170/de'])
  })

  it('comes from another printing if this one does not exist in the language', async () => {
    const { names } = setup({ [SEARCH]: { data: [{}, { printed_name: 'Weitsicht' }] } })
    expect(await names.find('farseek', 'de')).toBe('Weitsicht')
  })

  it('has the names of both sides', async () => {
    const card_faces = [{ name: 'Fire', printed_name: 'Feuer' }, { name: 'Ice' }]
    const { names } = setup({ '/cards/m13/170/de': { card_faces } })
    expect(await names.find('farseek', 'de')).toBe('Feuer // Ice')
  })

  it('is not asked for again soon when Scryfall does not know it', async () => {
    const { db, names, asked } = setup({})
    expect(await names.find('farseek', 'de')).toBeNull()
    expect(await names.find('farseek', 'de')).toBeNull()
    expect(asked).toEqual(['/cards/m13/170/de', SEARCH])
    db.exec("UPDATE local_names SET checked_at = datetime('now', '-31 days')")
    await names.find('farseek', 'de')
    expect(asked).toHaveLength(4)
  })

  it('is asked for again after a failure', async () => {
    const answers: Record<string, unknown> = { '/cards/m13/170/de': new TypeError('fetch failed') }
    const { names } = setup(answers)
    await expect(names.find('farseek', 'de')).rejects.toMatchObject({ statusCode: 502 })
    answers['/cards/m13/170/de'] = { printed_name: 'Weitsicht' }
    expect(await names.find('farseek', 'de')).toBe('Weitsicht')
  })

  it('needs no request for English, and none for unknown cards', async () => {
    const { names, asked } = setup({})
    expect(await names.find('farseek', 'en')).toBeNull()
    await expect(names.find('nothing', 'de')).rejects.toMatchObject({ statusCode: 404 })
    expect(asked).toEqual([])
  })
})
