import { beforeEach, describe, expect, it } from 'vitest'
import { entrySearchSchema } from '../shared/collections.ts'
import { createCollection, searchEntries } from './collections.ts'
import { exportCsv, importCsv, parseCsv } from './csv.ts'
import { openDb } from './db.ts'
import { insertCards, sampleCards } from './testing/cards.ts'

let db: ReturnType<typeof openDb>
let box: number

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, sampleCards())
  box = createCollection(db, 'Box').id
})

const entries = (collection = box) =>
  searchEntries(db, { ...entrySearchSchema.parse({ sort: 'name', desc: 'false' }), collection }).entries.map(
    ({ quantity, card, finish, language, condition }) =>
      [quantity, card.name.split(' // ')[0], card.setCode, finish, language, condition].join('|'),
  )

describe('parseCsv', () => {
  it('reads quotes, line breaks in cells, semicolons and a byte order mark', () => {
    expect(
      parseCsv('\uFEFFName;Count\r\n"Fire ""Ice""; Co";2\n\n"a\nb";1').map(({ line, cells }) => [line, cells]),
    ).toEqual([
      [1, ['Name', 'Count']],
      [2, ['Fire "Ice"; Co', '2']],
      [4, ['a\nb', '1']],
    ])
  })
})

describe('importCsv', () => {
  it.each([
    [
      'ManaBox',
      'Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,Scryfall ID,Condition,Language\nLightning Bolt,CLU,Ravnica,NUMBER,foil,uncommon,2,,near_mint,en',
      '2|Lightning Bolt|clu|foil|en|near_mint',
    ],
    [
      'Moxfield',
      '"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Collector Number"\n"3","0","Lightning Bolt","lea","Lightly Played","German","",""',
      '3|Lightning Bolt|lea|nonfoil|de|light_played',
    ],
    [
      'Deckbox',
      'Count,Name,Edition,Condition\n1,Lim-Dul the Necromancer,Time Spiral,Near Mint',
      '1|Lim-Dûl the Necromancer|tsp|nonfoil|en|near_mint',
    ],
    ['a plain list', 'Name\nDelver of Secrets', '1|Delver of Secrets|isd|nonfoil|en|near_mint'],
  ])('reads %s', (_label, csv, expected) => {
    const number = db.prepare(`SELECT collector_number AS n FROM cards WHERE set_code = 'clu'`).get()?.n
    expect(importCsv(db, box, csv.replace('NUMBER', String(number)))).toMatchObject({ problems: [] })
    expect(entries()).toEqual([expected])
  })

  it('reports lines it cannot read and imports the rest', () => {
    const csv = 'Quantity,Name,Set\n1,Lightnin Bolt,\nviele,Sol Ring,\n2,Sol Ring,LEA\n4,Sol Ring,'
    expect(importCsv(db, box, csv)).toEqual({
      added: 4,
      problems: [
        { line: 2, text: 'Lightnin Bolt', message: 'Diese Karte ist nicht in der Datenbank.' },
        { line: 3, text: 'Sol Ring', message: '„viele“ ist keine gültige Anzahl.' },
        { line: 4, text: 'Sol Ring', message: 'Diese Karte gibt es nicht im Set „LEA“.' },
      ],
    })
  })

  it('finds a card by its Scryfall ID, even with an unknown name', () => {
    const { id } = db.prepare(`SELECT id FROM cards WHERE set_code = 'lea'`).get() as { id: string }
    expect(importCsv(db, box, `Name,Scryfall ID\nBlitzschlag,${id.toUpperCase()}`)).toEqual({ added: 1, problems: [] })
    expect(entries()).toEqual(['1|Lightning Bolt|lea|nonfoil|en|near_mint'])
  })

  it('explains a file without card names', () => {
    expect(() => importCsv(db, box, 'a,b\n1,2')).toThrow('fehlt eine Spalte „Name“')
  })

  it('imports its own export without loss', () => {
    importCsv(
      db,
      box,
      'Quantity,Name,Set,Foil,Language,Condition\n2,Lightning Bolt,CLU,foil,de,played\n1,Delver of Secrets,,,ja,mint',
    )
    const copy = createCollection(db, 'Kopie').id
    importCsv(db, copy, exportCsv(db, box))
    expect(entries(copy)).toEqual(entries(box))
    expect(entries(copy)).toHaveLength(2)
  })
})
