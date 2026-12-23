import { useFileDialog } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { type Collection, type NewEntry, type PrintingSwitch, UNSORTED } from '../../../shared/collections.ts'
import type { ScanCandidate } from '../../../shared/scan/api.ts'
import { useAddCopiesToCollection } from '../../api/collections.ts'
import { useAddCopy, useRemoveCopy, useSwitchPrinting } from '../../api/scan.ts'
import { showUndo } from '../../components/undo.tsx'
import { type CopyKind, pickFinish, useAddDefaults } from '../card/useAddDefaults.ts'
import { scanPhoto } from './photo.ts'
import { decide, type FoundCard, improveGuess, type Question } from './scanner.ts'
import {
  type Scan,
  type ScannedCard,
  type ScannedCopy,
  type SessionRow,
  toScan,
  updateSession,
  useSession,
  withCertainty,
  withCopy,
  withoutCopy,
  withoutRows,
  withPrinting,
  withRows,
} from './session.ts'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]

export type ScanResults = ReturnType<typeof useScanResults>

/** Keeps what the scanner finds, first unsorted and in the list of this session, until it is added to a collection. */
export function useScanResults() {
  const { rows, questions } = useSession()
  const [{ collectionId: _, ...kind }, setDefaults] = useAddDefaults()
  const [isReadingPhoto, setReadingPhoto] = useState(false)

  const addCopy = useAddCopy<{ copy: NewEntry; scan: Scan }>((entry, { scan, copy }) =>
    updateSession((session) => ({ rows: withCopy(session.rows, scan, entry, copy.quantity) })),
  )
  const removeCopy = useRemoveCopy<{ copy: ScannedCopy & { quantity?: number } }>(({ copy }) =>
    updateSession((session) => ({ rows: withoutCopy(session.rows, copy, copy.quantity) })),
  )

  const switchPrinting = useSwitchPrinting<{
    change: PrintingSwitch
    copy: ScannedCopy
    card: ScannedCard
    quantity: number
  }>((entry, { copy, card, quantity }) =>
    updateSession((session) => ({ rows: withPrinting(session.rows, copy, card, entry, quantity) })),
  )

  const dropRows = (gone: SessionRow[]) => updateSession((session) => ({ rows: withoutRows(session.rows, gone) }))
  const returnRows = (gone: SessionRow[]) => updateSession((session) => ({ rows: withRows(session.rows, gone) }))
  const addToCollection = useAddCopiesToCollection<{ to: Collection; rows: SessionRow[] }>(
    ({ to, rows }) => rows.map(({ copy, quantity }) => ({ ...copy, quantity, to: to.id })),
    ({ rows }) => dropRows(rows),
    ({ rows }) => returnRows(rows),
  )

  const add = (found: FoundCard) => {
    const scannedIds = rows.map(({ card }) => card.id)
    const better = improveGuess(found, scannedIds, kind.finish)
    addCopy.mutate({
      scan: toScan(better),
      copy: {
        cardId: better.printing.id,
        collectionId: UNSORTED,
        finish: pickFinish(better.printing.finishes, kind.finish),
        language: better.language ?? kind.language,
        condition: kind.condition,
      },
    })
  }
  const close = (question: Question) =>
    updateSession((session) => ({ questions: session.questions.filter(({ id }) => id !== question.id) }))
  const onCard = (card: FoundCard, answered: Question | null = null) => {
    navigator.vibrate?.(FOUND_VIBRATION)
    if (answered) close(answered)
    add(card)
  }
  const onQuestion = (question: Question) => {
    navigator.vibrate?.(QUESTION_VIBRATION)
    updateSession((session) => ({ questions: [...session.questions, question] }))
  }

  const readPhoto = async (file: File) => {
    setReadingPhoto(true)
    try {
      const found = await scanPhoto(file)
      if (!found) {
        notifications.show({
          message: 'Auf dem Foto ist keine Karte zu erkennen. Fotografiere sie gerade von oben, ohne Spiegelung.',
          autoClose: 6000,
        })
      } else if ('card' in found) onCard(found.card)
      else onQuestion(found.question)
    } catch (error) {
      notifications.show({ color: 'red', message: (error as Error).message })
    } finally {
      setReadingPhoto(false)
    }
  }
  const photoDialog = useFileDialog({
    accept: 'image/*',
    multiple: false,
    onChange: (files) => files?.[0] && void readPhoto(files[0]),
  })

  return {
    rows,
    questions,
    kind,
    changeKind: (patch: Partial<CopyKind>) => setDefaults((defaults) => ({ ...defaults, ...patch })),
    onCard,
    onQuestion,
    close,
    answer(question: Question, candidate: ScanCandidate) {
      close(question)
      add(decide(candidate, question.texts))
    },
    undo: ({ copy }: SessionRow) => removeCopy.mutate({ copy }),
    isUndoing: removeCopy.isPending,
    changeQuantity(row: SessionRow, quantity: number) {
      const more = quantity - row.quantity
      if (more > 0) addCopy.mutate({ scan: row, copy: { ...row.copy, quantity: more } })
      else if (more < 0) removeCopy.mutate({ copy: { ...row.copy, quantity: -more } })
    },
    /** `quantity` is the number of copies that are this printing. */
    choosePrinting({ copy, card: before }: SessionRow, card: ScannedCard, quantity: number) {
      if (card.id === before.id) {
        updateSession((session) => ({ rows: withCertainty(session.rows, copy) }))
        return
      }
      const to = { cardId: card.id, finish: pickFinish(card.finishes, copy.finish) }
      switchPrinting.mutate({ change: { ...copy, quantity, to }, copy, card, quantity })
    },
    addTo: (to: Collection) => addToCollection.mutate({ to, rows }),
    isAdding: addToCollection.isPending,
    clear() {
      dropRows(rows)
      showUndo('Liste geleert, die Karten bleiben in „Alle Karten“', () => returnRows(rows))
    },
    isReadingPhoto,
    choosePhoto: photoDialog.open,
  }
}
