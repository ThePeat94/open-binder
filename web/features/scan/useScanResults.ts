import type { Collection } from '../../../shared/collections.ts'
import type { ScanCandidate } from '../../../shared/scan/api.ts'
import { useAddCopies } from '../../api/collections.ts'
import { LONG_VISIBLE_MS, showUndo } from '../../components/undo.tsx'
import { formatCards } from '../../format.ts'
import { type CopyKind, useAddDefaults } from '../card/useAddDefaults.ts'
import { t } from './messages.ts'
import { decide, type FoundCard, improveGuess, type Question } from './scanner.ts'
import {
  type ScannedCard,
  type SessionRow,
  toRow,
  totalsOf,
  updateSession,
  useSession,
  withoutRows,
  withPrinting,
  withQuantity,
  withRow,
  withRows,
} from './session.ts'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]

export type ScanResults = ReturnType<typeof useScanResults>

/** Keeps what the scanner finds in a list on this device, until the person adds it to a collection. */
export function useScanResults() {
  const { rows, questions } = useSession()
  const [{ collectionId: _, ...kind }, setDefaults] = useAddDefaults()

  const changeRows = (change: (rows: SessionRow[]) => SessionRow[]) =>
    updateSession((session) => ({ rows: change(session.rows) }))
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

  const add = (found: FoundCard) =>
    changeRows((all) => {
      const scannedIds = all.map(({ card }) => card.id)
      return withRow(all, toRow(improveGuess(found, scannedIds, kind.finish), kind))
    })
  const close = (question: Question) =>
    updateSession((session) => ({ questions: session.questions.filter(({ id }) => id !== question.id) }))

  return {
    rows,
    questions,
    kind,
    changeKind: (patch: Partial<CopyKind>) => setDefaults((defaults) => ({ ...defaults, ...patch })),
    onCard(card: FoundCard, answered: Question | null) {
      navigator.vibrate?.(FOUND_VIBRATION)
      if (answered) close(answered)
      add(card)
    },
    onQuestion(question: Question) {
      navigator.vibrate?.(QUESTION_VIBRATION)
      updateSession((session) => ({ questions: [...session.questions, question] }))
    },
    close,
    answer(question: Question, candidate: ScanCandidate) {
      close(question)
      add(decide(candidate, question.texts))
    },
    undo: ({ id, quantity }: SessionRow) => changeRows((all) => withQuantity(all, id, quantity - 1)),
    changeQuantity: ({ id }: SessionRow, quantity: number) => changeRows((all) => withQuantity(all, id, quantity)),
    /** `quantity` is the number of copies that are this printing. */
    choosePrinting: ({ id }: SessionRow, card: ScannedCard, quantity: number) =>
      changeRows((all) => withPrinting(all, id, card, quantity)),
    addTo: (to: Collection) => addToCollection.mutate({ to, rows }),
    isAdding: addToCollection.isPending,
    discard() {
      dropRows(rows)
      showUndo(t.discarded(formatCards(totalsOf(rows).cards)), () => returnRows(rows), LONG_VISIBLE_MS)
    },
  }
}
