import { useLocalStorage } from '@mantine/hooks'
import { useRef } from 'react'
import type { Collection, Language } from '../../../shared/collections.ts'
import type { ScanCandidate } from '../../../shared/scan/api.ts'
import { useAddCopies } from '../../api/collections.ts'
import { LONG_VISIBLE_MS, showUndo } from '../../components/undo.tsx'
import { formatCards } from '../../format.ts'
import { locale } from '../../i18n.ts'
import { type CopyKind, useAddDefaults } from '../card/useAddDefaults.ts'
import { t } from './messages.ts'
import { decide, type FoundCard, improveGuess, type Question } from './scanner.ts'
import {
  type OwnKind,
  quickLanguages,
  rowMeant,
  type ScannedCard,
  type SessionRow,
  settled,
  toRow,
  totalsOf,
  updateSession,
  useSession,
  withKind,
  withoutRows,
  withoutScan,
  withPrinting,
  withQuantity,
  withReadRow,
  withRow,
  withRows,
} from './session.ts'
import { useLocalNames } from './useLocalNames.ts'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]

export type ScanResults = ReturnType<typeof useScanResults>

/** Keeps what the scanner finds in a list on this device, until the person adds it to a collection. */
export function useScanResults() {
  const session = useSession()
  const { questions } = session
  const rows = useLocalNames(session.rows)
  const [{ language, condition }, setDefaults] = useAddDefaults()
  /** Nobody can see beforehand that the next card is a foil, so every card starts as a normal one. */
  const kind: CopyKind = { language, condition, finish: 'nonfoil' }
  const [earlierLanguages, rememberLanguages] = useLocalStorage<Language[]>({
    key: 'scan-languages',
    defaultValue: [],
    getInitialValueInEffect: false,
  })
  const usualLanguages: Language[] = ['en', locale, language, ...earlierLanguages]

  const changeRows = (change: (rows: SessionRow[]) => SessionRow[]) =>
    updateSession((session) => ({ rows: change(session.rows) }))
  const settleRows = () => {
    let all: SessionRow[] = []
    changeRows((rows) => {
      all = settled(rows)
      return all
    })
    return all
  }
  const dropRows = (gone: SessionRow[]) => changeRows((all) => withoutRows(all, gone))
  const returnRows = (gone: SessionRow[]) => changeRows((all) => withRows(all, gone))
  const addToCollection = useAddCopies<{ to: Collection; rows: SessionRow[] }>(
    ({ to, rows }) =>
      rows.map(({ card, finish, language, condition, quantity }) => ({
        cardId: card.id,
        collectionId: to.id,
        finish,
        language,
        condition,
        quantity,
      })),
    ({ rows }) => dropRows(rows),
    ({ rows }) => returnRows(rows),
  )

  const improve = (found: FoundCard, { finish }: CopyKind, others: SessionRow[]) =>
    improveGuess(
      found,
      others.map(({ card }) => card.id),
      finish,
    )
  /** What was chosen when a card was scanned still counts when its small print is read. */
  const kinds = useRef(new Map<number, CopyKind>())
  const lastCardAt = useRef(Number.NEGATIVE_INFINITY)
  const close = (question: Question) =>
    updateSession((session) => ({ questions: session.questions.filter(({ id }) => id !== question.id) }))

  return {
    rows,
    questions,
    kind,
    changeKind: (patch: Partial<CopyKind>) => setDefaults((defaults) => ({ ...defaults, ...patch })),
    onCard(id: number, card: FoundCard, answered: Question | null) {
      navigator.vibrate?.(FOUND_VIBRATION)
      lastCardAt.current = performance.now()
      if (answered) close(answered)
      kinds.current.set(id, kind)
      changeRows((all) => withRow(all, toRow(improve(card, kind, all), kind, { id, isReading: true })))
    },
    onRead(id: number, card: FoundCard) {
      const before = kinds.current.get(id) ?? kind
      kinds.current.delete(id)
      changeRows((all) => {
        const chosen = all.find((row) => row.id === id)?.chosen
        const wanted = { ...before, ...chosen }
        const others = all.filter((row) => row.id !== id)
        const found = { ...improve(card, wanted, others), language: chosen?.language ?? card.language }
        return withReadRow(all, toRow(found, wanted, { id }))
      })
    },
    onForget: (id: number) => changeRows((all) => withoutScan(all, id)),
    onQuestion(question: Question) {
      navigator.vibrate?.(QUESTION_VIBRATION)
      updateSession((session) => ({ questions: [...session.questions, question] }))
    },
    close,
    answer(question: Question, candidate: ScanCandidate) {
      close(question)
      changeRows((all) => withRow(all, toRow(improve(decide(candidate, question.texts), kind, all), kind)))
    },
    /** For the bars over the camera image, which move up with every new card. */
    meant: (row: SessionRow) => rowMeant(rows, row, performance.now() - lastCardAt.current),
    undo: ({ id, quantity }: SessionRow) => changeRows((all) => withQuantity(all, id, quantity - 1)),
    /** Without a `quantity` only one copy, because the others may be different. */
    changeCopies({ id }: SessionRow, change: Partial<OwnKind>, quantity = 1) {
      const { language: chosen } = change
      if (chosen) rememberLanguages((before) => [chosen, ...before.filter((other) => other !== chosen)])
      changeRows((all) => withKind(all, id, change, quantity))
    },
    languagesFor: (row: SessionRow, count = 3) => quickLanguages(rows, row, usualLanguages, count),
    changeQuantity: ({ id }: SessionRow, quantity: number) => changeRows((all) => withQuantity(all, id, quantity)),
    /** `quantity` is the number of copies that are this printing. */
    choosePrinting: ({ id }: SessionRow, card: ScannedCard, quantity: number) =>
      changeRows((all) => withPrinting(all, id, card, quantity)),
    addTo: (to: Collection) => addToCollection.mutate({ to, rows: settleRows() }),
    isAdding: addToCollection.isPending,
    discard() {
      const all = settleRows()
      dropRows(all)
      showUndo(t.discarded(formatCards(totalsOf(all).cards)), () => returnRows(all), LONG_VISIBLE_MS)
    },
  }
}
