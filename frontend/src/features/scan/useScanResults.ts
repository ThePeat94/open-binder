import { useRef } from 'react'
import { LONG_VISIBLE_MS, showUndo } from '../../components/undo.tsx'
import { formatCards } from '../../format.ts'
import { locale } from '../../i18n.ts'
import type { Language } from '../../shared/collections.ts'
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
import { usePiles } from './usePiles.ts'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]

const changeRows = async (
  change: (rows: SessionRow[]) => SessionRow[],
  options?: Parameters<typeof updateSession>[1],
) => (await updateSession(({ rows }) => ({ rows: change(rows) }), options))?.rows

export type ScanResults = ReturnType<typeof useScanResults>

/** Keeps what the scanner finds in a list on this device, until the person adds it to a collection. */
export function useScanResults() {
  const session = useSession()
  const { questions, piles } = session
  const rows = useLocalNames(session.rows)
  const [{ language, condition }, setDefaults] = useAddDefaults()
  /** Nobody can see beforehand that the next card is a foil, so every card starts as a normal one. */
  const kind: CopyKind = { language, condition, finish: 'nonfoil' }
  const [earlierLanguages, rememberLanguages] = useStored<Language[]>('scan-languages', [])
  const usualLanguages: Language[] = ['en', locale, language, ...earlierLanguages]

  const putBack = (gone: SessionRow[]) => changeRows((all) => putBackRows(all, gone))
  const { sending, send, addTo } = usePiles()
  const sounds = useSounds()
  /** Whoever answers a question counts its card only once, even with two quick taps or in two windows. */
  const count = async (toRowAmong: (others: SessionRow[]) => SessionRow, question?: Question) => {
    let latest: SessionRow | undefined
    const isStored = await updateSession(({ rows, questions }) => {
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
    updateSession(({ questions }) => ({ questions: questions.filter(({ id }) => id !== question.id) }))

  return {
    rows,
    questions,
    piles,
    sending,
    send,
    addTo,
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
      const isStored = await changeRows(
        (all) => {
          const chosen = all.find((row) => row.id === id)?.chosen
          const wanted = { ...before, ...chosen }
          const others = all.filter((row) => row.id !== id)
          const found = { ...improve(card, wanted, others), language: chosen?.language ?? card.language }
          const read = toRow(found, wanted, { id })
          sound = valueSoundAfterReading(all, read)
          return finishReading(all, read)
        },
        { mayUseReserve: true },
      )
      if (isStored) sounds.ring(sound)
    },
    onForget: (id: number) => changeRows((all) => forgetScan(all, id)),
    onQuestion(question: Question) {
      navigator.vibrate?.(QUESTION_VIBRATION)
      sounds.play('question')
      void updateSession(({ questions }) => ({ questions: [...questions, question] }))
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
