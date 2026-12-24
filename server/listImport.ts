import type { DatabaseSync } from 'node:sqlite'
import { FINISHES, type Finish, UNSORTED } from '../shared/collections.ts'
import type { ListFolder, ListInput, ListPreview, ListProblem, ListResult } from '../shared/listImport.ts'
import { createCardFinder, describeDifference } from './cardFinder.ts'
import { createCollection, insertEntry, listCollections, takeCopies } from './collections.ts'
import { transaction } from './db.ts'
import { UserError } from './errors.ts'
import { type ListRow, readListFile } from './listFile.ts'

const MAX_QUANTITY = 9999
const MAX_NAME = 80
/** Lists and decks of other apps often hold cards that are only wished for, or that are in a binder as well. */
const OWNED_KINDS = ['', 'binder', 'folder']

type Copy = Omit<ListResult['copies'][number], 'collectionId'>
type Placed = Copy & {
  /** The number of a collection, or the name of one that does not exist yet. */
  target: number | string
  /** Equal copies that are there already. */
  present: number
}

export function previewList(db: DatabaseSync, input: ListInput): ListPreview {
  const { source, folders, placed, problems } = plan(db, input)
  const sum = (count: (copy: Placed) => number) => placed.reduce((total, copy) => total + count(copy), 0)
  return {
    source,
    folders,
    cards: sum(({ quantity }) => quantity),
    present: sum(({ quantity, present }) => Math.min(quantity, present)),
    problems,
  }
}

export function importList(db: DatabaseSync, input: ListInput): ListResult {
  const { placed } = plan(db, input)
  return transaction(db, () => {
    const created = new Map<string, number>()
    const idOf = (target: number | string) => {
      if (typeof target === 'number') return target
      const key = target.toLowerCase()
      const id = created.get(key) ?? createCollection(db, target).id
      created.set(key, id)
      return id
    }
    const copies = placed.flatMap(({ target, present, ...copy }) => {
      const quantity = copy.quantity - (input.onlyMissing ? present : 0)
      if (quantity <= 0) return []
      const added = { ...copy, quantity, collectionId: idOf(target) }
      insertEntry(db, added)
      return [added]
    })
    return { copies, created: [...created.values()] }
  })
}

/** Collections that the import has created stay when there are other cards in them by now. */
export function undoListImport(db: DatabaseSync, { copies, created }: ListResult): void {
  const removeEmpty = db.prepare(
    'DELETE FROM collections WHERE id = ? AND id != ? AND id NOT IN (SELECT collection_id FROM entries)',
  )
  transaction(db, () => {
    for (const copy of copies) takeCopies(db, copy)
    for (const id of created) removeEmpty.run(id, UNSORTED)
  })
}

function plan(db: DatabaseSync, { text, to, folders: chosen }: ListInput) {
  const { source, rows } = readListFile(text)
  const { copies, problems } = findCards(db, rows)
  if (copies.length === 0) {
    throw new UserError(
      'Darin steht keine bekannte Karte. Die App liest CSV-Dateien mit einer Spalte „Name“ oder „Scryfall ID“ und Listen mit einer Karte pro Zeile.',
    )
  }
  const folders = listFolders(copies, chosen)
  const isChosen = new Map(folders.map((folder) => [folder.id, folder.isChosen]))
  const isWanted = (row: ListRow) => isChosen.get(folderId(row)) ?? true
  const wanted = copies.filter(({ row }) => isWanted(row))
  const placed = place(
    db,
    wanted.map(({ row, copy }) => ({ copy, target: to ?? (row.folder.slice(0, MAX_NAME) || UNSORTED) })),
  )
  return {
    source,
    folders,
    placed,
    problems: problems.filter(({ row }) => isWanted(row)).map(({ problem }) => problem),
  }
}

function findCards(db: DatabaseSync, rows: ListRow[]) {
  const finder = createCardFinder(db)
  const copies: { row: ListRow; copy: Copy }[] = []
  const problems: { row: ListRow; problem: ListProblem }[] = []
  for (const row of rows) {
    const { line, text, quantity, finish, language, condition } = row
    const report = (message: string, added: boolean) => problems.push({ row, problem: { line, text, message, added } })
    if (quantity === 0) continue
    if (row.isProxy) {
      report('Das ist ein Proxy.', false)
      continue
    }
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
      report('Die Anzahl ist keine Zahl von 1 bis 9999.', false)
      continue
    }
    const card = finder.find(row)
    if (!card) {
      report('Unbekannte Karte.', false)
      continue
    }
    if (card.differs) report(describeDifference(card, row.set || row.setName, row.number), true)
    copies.push({
      row,
      copy: { cardId: card.id, quantity, finish: toAvailable(finish, card.finishes), language, condition },
    })
  }
  return { copies, problems }
}

function toAvailable(wanted: Finish, available: string): Finish {
  const finishes = available.split(',')
  if (finishes.includes(wanted)) return wanted
  return FINISHES.find((finish) => finishes.includes(finish)) ?? wanted
}

/** A binder and a list may have the same name. */
const folderId = ({ kind, folder }: ListRow) => `${kind}/${folder}`

function listFolders(copies: { row: ListRow; copy: Copy }[], chosen: string[] | null): ListFolder[] {
  const folders = new Map<string, ListFolder>()
  const isOwned = ({ kind }: ListRow) => OWNED_KINDS.includes(kind)
  const hasOwned = copies.some(({ row }) => isOwned(row))
  for (const { row, copy } of copies) {
    const id = folderId(row)
    const isChosen = chosen ? chosen.includes(id) : isOwned(row) || !hasOwned
    const folder = folders.get(id) ?? { id, name: row.folder, kind: row.kind, cards: 0, isChosen }
    folder.cards += copy.quantity
    folders.set(id, folder)
  }
  const all = [...folders.values()]
  return all.some(({ name }) => name) ? all : []
}

/** Adds up equal copies that go to the same place. */
function place(db: DatabaseSync, copies: { copy: Copy; target: number | string }[]): Placed[] {
  const idByName = new Map(listCollections(db).map(({ id, name }) => [name.toLowerCase(), id]))
  const present = db.prepare(
    `SELECT quantity FROM entries
     WHERE collection_id = ? AND card_id = ? AND finish = ? AND language = ? AND condition = ?`,
  )
  const placed = new Map<string, Placed>()
  for (const { copy, target } of copies) {
    const { cardId, finish, language, condition } = copy
    const id = typeof target === 'number' ? target : idByName.get(target.toLowerCase())
    const key = [id ?? target.toString().toLowerCase(), cardId, finish, language, condition].join('\n')
    const before = placed.get(key)
    if (before) {
      before.quantity += copy.quantity
      continue
    }
    const there = id === undefined ? undefined : present.get(id, cardId, finish, language, condition)
    placed.set(key, { ...copy, target: id ?? target, present: Number(there?.quantity ?? 0) })
  }
  return [...placed.values()]
}
