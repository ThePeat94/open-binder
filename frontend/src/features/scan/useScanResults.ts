import { notifications } from '@mantine/notifications'
import { useRef } from 'react'
import { useAddCopies } from '../../api/entries.ts'
import { LONG_VISIBLE_MS, showUndo } from '../../components/undo.tsx'
import { formatCards } from '../../format.ts'
import { locale } from '../../i18n.ts'
import type { Collection, Language } from '../../shared/collections.ts'
import type { ScanCandidate } from '../../shared/scan/api.ts'
import { useStored } from '../../useStored.ts'
import { type CopyKind, useAddDefaults } from '../card/useAddDefaults.ts'
import { decide, type FoundCard, improveGuess } from './decide.ts'
import { t } from './messages.ts'
import {
  addScan,
  addToQuantity,
  finishReading,
  forgetScan,
  type OwnKind,
  putBackRows,
  quickLanguages,
  removeRows,
  rowMeant,
  type ScannedCard,
  type SessionRow,
  setKind,
  setPrinting,
  stopReading,
  toRow,
  totalsOf,
} from './rows.ts'
import type { Question } from './scanner.ts'
import { updateSession, useSession } from './session.ts'
import { type ValueSound, valueSoundAfterReading, valueSoundOf } from './sounds/choice.ts'
import { useSounds } from './sounds/useSounds.ts'
import { useLocalNames } from './useLocalNames.ts'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]
/** Long enough for somebody who looks at the cards. */
const NO_SPACE_VISIBLE_MS = 15_000

/** Answers null when the change could not be stored, after telling the person. */
async function update(change: Parameters<typeof updateSession>[0]) {
  const next = await updateSession(change)
  if (!next) notifications.show({ id: 'no space', color: 'red', message: t.noSpace, autoClose: NO_SPACE_VISIBLE_MS })
  return next
}

const changeRows = async (change: (rows: SessionRow[]) => SessionRow[]) =>
  (await update(({ rows }) => ({ rows: change(rows) })))?.rows

export type ScanResults = ReturnType<typeof useScanResults>

/** Keeps what the scanner finds in a list on this device, until the person adds it to a collection. */
export function useScanResults() {
  const session = useSession()
  const { questions } = session
  const rows = useLocalNames(session.rows)
  const [{ language, condition }, setDefaults] = useAddDefaults()
  /** Nobody can see beforehand that the next card is a foil, so every card starts as a normal one. */
  const kind: CopyKind = { language, condition, finish: 'nonfoil' }
  const [earlierLanguages, rememberLanguages] = useStored<Language[]>('scan-languages', [])
  const usualLanguages: Language[] = ['en', locale, language, ...earlierLanguages]

  const putBack = (gone: SessionRow[]) => changeRows((all) => putBackRows(all, gone))
  const addCopies = useAddCopies()
  const sounds = useSounds()
  /** Whoever answers a question counts its card only once, even with two quick taps or in two windows. */
  const count = async (toRowAmong: (others: SessionRow[]) => SessionRow, question?: Question) => {
    let latest: SessionRow | undefined
    const isStored = await update(({ rows, questions }) => {
      if (question && !questions.some(({ id }) => id === question.id)) return {}
      const next = addScan(rows, toRowAmong(rows))
      latest = next[0]
      return { rows: next, questions: questions.filter(({ id }) => id !== question?.id) }
    })
    if (!isStored || !latest) return
    navigator.vibrate?.(FOUND_VIBRATION)
    sounds.play('scan')
    sounds.ring(valueSoundOf(latest))
  }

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
    update(({ questions }) => ({ questions: questions.filter(({ id }) => id !== question.id) }))

  return {
    rows,
    questions,
    kind,
    sounds,
    changeKind: (patch: Partial<CopyKind>) => setDefaults((defaults) => ({ ...defaults, ...patch })),
    onCard(id: number, card: FoundCard, answered: Question | null) {
      lastCardAt.current = performance.now()
      if (answered) void close(answered)
      kinds.current.set(id, kind)
      void count((all) => toRow(improve(card, kind, all), kind, { id, isReading: true }))
    },
    async onRead(id: number, card: FoundCard) {
      const before = kinds.current.get(id) ?? kind
      kinds.current.delete(id)
      let sound: ValueSound | null = null
      const isStored = await changeRows((all) => {
        const chosen = all.find((row) => row.id === id)?.chosen
        const wanted = { ...before, ...chosen }
        const others = all.filter((row) => row.id !== id)
        const found = { ...improve(card, wanted, others), language: chosen?.language ?? card.language }
        const read = toRow(found, wanted, { id })
        sound = valueSoundAfterReading(all, read)
        return finishReading(all, read)
      })
      if (isStored) sounds.ring(sound)
    },
    onForget: (id: number) => changeRows((all) => forgetScan(all, id)),
    onQuestion(question: Question) {
      navigator.vibrate?.(QUESTION_VIBRATION)
      sounds.play('question')
      void update(({ questions }) => ({ questions: [...questions, question] }))
    },
    close,
    answer(question: Question, candidate: ScanCandidate) {
      void count((all) => toRow(improve(decide(candidate, question.texts), kind, all), kind), question)
    },
    /** For the bars over the camera image, which move up with every new card. */
    meant: (row: SessionRow) => rowMeant(rows, row, performance.now() - lastCardAt.current),
    undo: ({ id }: SessionRow) => changeRows((all) => addToQuantity(all, id, -1)),
    /** Without a `quantity` only one copy, because the others may be different. */
    changeCopies({ id }: SessionRow, change: Partial<OwnKind>, quantity = 1) {
      const { language: chosen } = change
      if (chosen) rememberLanguages((before) => [chosen, ...before.filter((other) => other !== chosen)])
      void changeRows((all) => setKind(all, id, change, quantity))
    },
    languagesFor: (row: SessionRow, count = 3) => quickLanguages(rows, row, usualLanguages, count),
    changeQuantity: ({ id, quantity: shown }: SessionRow, quantity: number) =>
      changeRows((all) => addToQuantity(all, id, quantity - shown)),
    /** `quantity` is the number of copies that are this printing. */
    choosePrinting: ({ id }: SessionRow, card: ScannedCard, quantity: number) =>
      changeRows((all) => setPrinting(all, id, card, quantity)),
    async addTo(to: Collection) {
      const all = await changeRows((rows) => stopReading(rows))
      if (!all?.length) return
      const copies = all.map(({ card, finish, language, condition, quantity }) => ({
        cardId: card.id,
        collectionId: to.id,
        finish,
        language,
        condition,
        quantity,
      }))
      addCopies.mutate({
        to,
        copies,
        onAdded: () => changeRows((rows) => removeRows(rows, all)),
        onUndone: () => putBack(all),
      })
    },
    isAdding: addCopies.isPending,
    async discard() {
      let all: SessionRow[] = []
      await changeRows((rows) => {
        all = stopReading(rows)
        return []
      })
      if (!all.length) return
      showUndo(t.discarded(formatCards(totalsOf(all).cards)), () => putBack(all), LONG_VISIBLE_MS)
    },
  }
}
