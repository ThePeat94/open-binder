import { beforeEach, describe, expect, it } from 'vitest'
import { entrySearchSchema, newEntrySchema, UNSORTED } from '../shared/collections.ts'
import type { ListInput } from '../shared/listImport.ts'
import { addEntry, createCollection, listCollections, searchEntries } from './collections.ts'
import { exportCsv } from './csv.ts'
import { openDb } from './db.ts'
import { importList, previewList, undoListImport } from './listImport.ts'
import { insertCards, sampleCards } from './testing/cards.ts'

const MANABOX =
  'Binder Name,Binder Type,Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price,Misprint,Altered,Signed,Condition,Language,Proxy,Purchase price currency,Added'

let db: ReturnType<typeof openDb>
let printings: Record<string, { id: string; number: string }>

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, sampleCards())
  const rows = db.prepare('SELECT id, set_code AS code, collector_number AS number FROM cards').all()
  printings = Object.fromEntries(rows.map(({ code, id, number }) => [code, { id: String(id), number: String(number) }]))
})

const printing = (set: string) => printings[set] as { id: string; number: string }
const input = (text: string, rest: Partial<ListInput> = {}): ListInput => ({
  text,
  to: null,
  folders: null,
  onlyMissing: true,
  ...rest,
})

const entries = (collection?: number) =>
  searchEntries(db, { ...entrySearchSchema.parse({ sort: 'name', desc: 'false' }), collection }).entries.map(
    ({ quantity, card, finish, language, condition }) =>
      [quantity, card.name.split(' // ')[0], card.setCode, finish, language, condition].join('|'),
  )
const collections = () => Object.fromEntries(listCollections(db).map(({ name, cards }) => [name, cards]))

const manaBox = (...rows: { binder?: string; kind?: string; set: string; quantity?: number; proxy?: boolean }[]) =>
  [
    MANABOX,
    ...rows.map(({ binder = 'Ordner', kind = 'binder', set, quantity = 1, proxy = false }) =>
      [binder, kind, 'x', set.toUpperCase(), 'x', printing(set).number, 'normal', 'rare', quantity, 1, printing(set).id]
        .concat([
          '0.12',
          'false',
          'false',
          'false',
          'near_mint',
          'de',
          String(proxy),
          'EUR',
          '2025-12-27T23:37:19.215Z',
        ])
        .join(','),
    ),
  ].join('\n')

describe('the files of other apps', () => {
  const cases: [string, string, string][] = [
    [
      'ManaBox',
      `${MANABOX}\nOrdner,binder,"Lightning Bolt",CLU,Ravnica: Clue Edition,<number>,foil,uncommon,2,1,<id>,0.12,false,false,false,near_mint,zh_CN,false,EUR,2025-12-27T23:37:19.215Z`,
      '2|Lightning Bolt|clu|foil|zhs|near_mint',
    ],
    [
      'Moxfield',
      '"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"\n"2","0","Lightning Bolt","clu","Good (Lightly Played)","German","foil","","2024-01-01","<number>","False","False",""',
      '2|Lightning Bolt|clu|foil|de|light_played',
    ],
    [
      'Archidekt',
      'Quantity,Name,Finish,Condition,Date Added,Language,Purchase Price,Tags,Edition Name,Edition Code,Multiverse Id,Scryfall ID,Collector Number\n2,Lightning Bolt,Foil,MP,2024-01-01,JP,,,Ravnica: Clue Edition,clu,1,<id>,<number>',
      '2|Lightning Bolt|clu|foil|ja|played',
    ],
    [
      'Deckbox',
      'Count,Tradelist Count,Name,Edition,Edition Code,Card Number,Condition,Language,Foil,Signed,Artist Proof,Printing Id,Printing Note\n2,0,Lightning Bolt,Ravnica: Clue Edition,XYZ,<number>,Near Mint,English,foil,,,1,',
      '2|Lightning Bolt|clu|foil|en|near_mint',
    ],
    [
      'Dragon Shield',
      '"sep=,"\nFolder Name,Quantity,Trade Quantity,Card Name,Set Code,Set Name,Card Number,Condition,Printing,Language,Price Bought,Date Bought,LOW,MID,MARKET\nOrdner,2,0,Lightning Bolt,CLU,Ravnica: Clue Edition,<number>,LightPlayed,Surge Foil,German,0,2024-01-01,1,1,1',
      '2|Lightning Bolt|clu|foil|de|light_played',
    ],
    [
      'Sorted',
      'sep=,\nList Type,List Name,Collection,Format,Board,Quantity,Card Name,Set Code,Set Name,Card Number,Condition,Printing,Rarity,Language\nFolder,Ordner,,,,2,Lightning Bolt,clu,Ravnica: Clue Edition,<number>,NearMint,Foil,uncommon,tw',
      '2|Lightning Bolt|clu|foil|zht|near_mint',
    ],
    [
      'Helvault',
      'collector_number,extras,language,name,oracle_id,quantity,scryfall_id,set_code,set_name\n<number>,foil,de,Lightning Bolt,x,2,<id>,clu,Ravnica: Clue Edition',
      '2|Lightning Bolt|clu|foil|de|near_mint',
    ],
    [
      'Deckstats',
      'amount,card_name,is_foil,is_pinned,set_id,set_code\n2,"Lightning Bolt",1,0,4711,CLU',
      '2|Lightning Bolt|clu|foil|en|near_mint',
    ],
    [
      'MTGGoldfish',
      'Card,Set ID,Set Name,Quantity,Foil,Variation,Collector Number,Scryfall ID\nLightning Bolt,CLU,Ravnica: Clue Edition,2,foil,,<number>,<id>',
      '2|Lightning Bolt|clu|foil|en|near_mint',
    ],
    [
      'TCGplayer',
      'Quantity,Name,Simple Name,Set,Card Number,Set Code,Printing,Condition,Language,Rarity,Product ID,SKU\n2,Lightning Bolt,Lightning Bolt,Ravnica: Clue Edition,<number>,CLU,Foil,Lightly Played,English,U,1,1',
      '2|Lightning Bolt|clu|foil|en|light_played',
    ],
    [
      'TopDecked',
      'QUANTITY,NAME,SETCODE,SETNAME,COLLECTOR NUMBER,FINISH,LANG,CONDITION\n2,Lightning Bolt,clu,Ravnica: Clue Edition,<number>,FOIL,de,NM',
      '2|Lightning Bolt|clu|foil|de|near_mint',
    ],
  ]
  it.each(cases)('reads %s', (app, file, expected) => {
    const text = file.replace('<number>', printing('clu').number).replace('<id>', printing('clu').id)
    expect(previewList(db, input(text))).toMatchObject({ source: app, cards: 2, present: 0, problems: [] })
    importList(db, input(text))
    expect(entries()).toEqual([expected])
  })

  it.each([
    ['only names', 'Name\nDelver of Secrets', '1|Delver of Secrets|isd|nonfoil|en|near_mint'],
    [
      'names of sets',
      'Count,Name,Edition\n1,Lim-Dul the Necromancer,Time Spiral',
      '1|Lim-Dûl the Necromancer|tsp|nonfoil|en|near_mint',
    ],
    ['a list with one card per line', '3x Sol Ring *F*', '3|Sol Ring|blc|foil|en|near_mint'],
    [
      'semicolons, as Excel writes them in Germany',
      'Anzahl;Karte;Sprache\n2;Sol Ring;German',
      '2|Sol Ring|blc|nonfoil|de|near_mint',
    ],
  ])('reads %s', (_label, text, expected) => {
    expect(previewList(db, input(text))).toMatchObject({ source: null, folders: [], problems: [] })
    importList(db, input(text))
    expect(entries(UNSORTED)).toEqual([expected])
  })

  it('finds a card by its Scryfall ID, even with an unknown name', () => {
    importList(db, input(`Name,Scryfall ID\nBlitzschlag,${printing('lea').id.toUpperCase()}`))
    expect(entries()).toEqual(['1|Lightning Bolt|lea|nonfoil|en|near_mint'])
  })

  it('imports its own export without loss', () => {
    const box = createCollection(db, 'Box').id
    const list =
      'Quantity,Name,Set,Foil,Language,Condition\n2,Lightning Bolt,CLU,foil,de,played\n1,Delver of Secrets,,,ja,mint'
    importList(db, input(list, { to: box }))
    const copy = createCollection(db, 'Kopie').id
    importList(db, input(exportCsv(db, box), { to: copy }))
    expect(entries(copy)).toEqual(entries(box))
    expect(entries(copy)).toHaveLength(2)
  })
})

describe('problems', () => {
  it('reports lines it cannot read and imports the rest', () => {
    const text =
      'Quantity,Name,Set,Number\n1,Lightnin Bolt,,\nviele,Sol Ring,,\n2,Sol Ring,LEA,7\n4,Sol Ring,,\n0,Sol Ring,,'
    const { cards, problems } = previewList(db, input(text))
    expect(cards).toBe(6)
    expect(problems).toEqual([
      { line: 2, text: 'Lightnin Bolt', message: 'Unbekannte Karte.', added: false },
      { line: 3, text: 'Sol Ring', message: 'Die Anzahl ist keine Zahl von 1 bis 9999.', added: false },
      { line: 4, text: 'Sol Ring', message: 'Druck LEA 7 nicht gefunden, einen anderen gewählt.', added: true },
    ])
    importList(db, input(text))
    expect(entries()).toEqual(['6|Sol Ring|blc|nonfoil|en|near_mint'])
  })

  it('leaves out proxies', () => {
    const { cards, problems } = previewList(db, input(manaBox({ set: 'blc' }, { set: 'lea', proxy: true })))
    expect(cards).toBe(1)
    expect(problems).toMatchObject([{ line: 3, message: 'Das ist ein Proxy.', added: false }])
  })

  it.each([['a,b\n1,2'], ['Hallo'], ['']])('explains that %j has no cards', (text) => {
    expect(() => previewList(db, input(text))).toThrow('Darin steht keine bekannte Karte.')
  })
})

describe('folders', () => {
  const file = () =>
    manaBox(
      { binder: 'Hobbit', set: 'blc', quantity: 3 },
      { binder: 'Rares', set: 'lea' },
      { binder: 'Rares', set: 'lea' },
      { binder: 'Wunschliste', kind: 'list', set: 'arb', quantity: 4 },
    )

  it('turns every binder into a collection and uses one that has the same name', () => {
    const hobbit = createCollection(db, 'hobbit').id
    const { created } = importList(db, input(file()))
    expect(created).toHaveLength(1)
    expect(collections()).toEqual({ hobbit: 3, Rares: 2, 'Ohne Kollektion': 0 })
    expect(entries(hobbit)).toEqual(['3|Sol Ring|blc|nonfoil|de|near_mint'])
  })

  it('leaves out lists until the user chooses them', () => {
    const preview = previewList(db, input(file()))
    expect(preview).toMatchObject({ source: 'ManaBox', cards: 5 })
    expect(preview.folders).toEqual([
      { id: 'binder/Hobbit', name: 'Hobbit', kind: 'binder', cards: 3, isChosen: true },
      { id: 'binder/Rares', name: 'Rares', kind: 'binder', cards: 2, isChosen: true },
      { id: 'list/Wunschliste', name: 'Wunschliste', kind: 'list', cards: 4, isChosen: false },
    ])
    importList(db, input(file(), { folders: ['list/Wunschliste'] }))
    expect(collections()).toEqual({ Wunschliste: 4, 'Ohne Kollektion': 0 })
  })

  it('chooses a list when there is nothing else in the file', () => {
    expect(previewList(db, input(manaBox({ kind: 'list', set: 'arb', quantity: 4 }))).cards).toBe(4)
  })

  it('reports only problems of the chosen folders', () => {
    const text = `${file()}\nWunschliste,list,Unbekannt,XXX,X,1,normal,rare,1`
    expect(previewList(db, input(text)).problems).toEqual([])
    expect(previewList(db, input(text, { folders: ['list/Wunschliste'] })).problems).toHaveLength(1)
  })

  it('puts everything into one collection, which may be new', () => {
    importList(db, input(file(), { to: 'Alles aus ManaBox' }))
    expect(collections()).toEqual({ 'Alles aus ManaBox': 5, 'Ohne Kollektion': 0 })
    importList(db, input('1 Sol Ring', { to: 'alles aus manabox' }))
    expect(collections()).toEqual({ 'Alles aus ManaBox': 6, 'Ohne Kollektion': 0 })
  })

  it('keeps cards without a folder unsorted', () => {
    importList(db, input(manaBox({ binder: '', kind: '', set: 'blc' }, { binder: 'Rares', set: 'lea' })))
    expect(collections()).toEqual({ Rares: 1, 'Ohne Kollektion': 1 })
  })
})

describe('importing again', () => {
  it('adds only what is missing, unless the user wants all of it', () => {
    importList(db, input(manaBox({ set: 'blc', quantity: 2 })))
    const text = manaBox({ set: 'blc', quantity: 3 }, { set: 'lea' })
    expect(previewList(db, input(text))).toMatchObject({ cards: 4, present: 2 })
    expect(importList(db, input(text)).copies.map(({ quantity }) => quantity)).toEqual([1, 1])
    expect(collections()).toMatchObject({ Ordner: 4 })
    expect(importList(db, input(text))).toEqual({ copies: [], created: [] })
    importList(db, input(text, { onlyMissing: false }))
    expect(collections()).toMatchObject({ Ordner: 8 })
  })

  it('creates no collection for a folder that adds nothing', () => {
    importList(db, input(manaBox({ set: 'blc' }), { to: UNSORTED }))
    importList(db, input(manaBox({ set: 'blc' }), { to: UNSORTED }))
    expect(collections()).toEqual({ 'Ohne Kollektion': 1 })
  })
})

describe('undoing an import', () => {
  it('takes back the added copies and the new collections', () => {
    const box = createCollection(db, 'Box').id
    addEntry(db, { ...newEntrySchema.parse({ cardId: printing('blc').id, language: 'de' }), collectionId: box })
    const result = importList(
      db,
      input(manaBox({ binder: 'Box', set: 'blc', quantity: 3 }, { binder: 'Neu', set: 'lea' })),
    )
    expect(collections()).toEqual({ Box: 3, Neu: 1, 'Ohne Kollektion': 0 })
    undoListImport(db, result)
    expect(collections()).toEqual({ Box: 1, 'Ohne Kollektion': 0 })
  })

  it('keeps a new collection that has other cards by now', () => {
    const result = importList(db, input('1 Sol Ring', { to: 'Neu' }))
    const [id = 0] = result.created
    addEntry(db, { ...newEntrySchema.parse({ cardId: printing('lea').id }), collectionId: id })
    undoListImport(db, result)
    expect(collections()).toEqual({ Neu: 1, 'Ohne Kollektion': 0 })
  })
})
