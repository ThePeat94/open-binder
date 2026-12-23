import { useFileDialog } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { NewEntry } from '../../../shared/collections.ts'
import type { ScanCandidate } from '../../../shared/scan/api.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { useAddCopy, useRemoveCopy } from '../../api/scan.ts'
import { type AddDefaults, pickFinish, useAddDefaults } from '../card/useAddDefaults.ts'
import { scanPhoto } from './photo.ts'
import { decide, type FoundCard, type Question } from './scanner.ts'
import {
  type ScannedCard,
  type ScannedCopy,
  type SessionRow,
  updateSession,
  useSession,
  withCopy,
  withoutCopy,
} from './session.ts'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]

export type ScanResults = ReturnType<typeof useScanResults>

/** Puts what the scanner finds into the collection and keeps the list of this session. */
export function useScanResults() {
  const { rows, questions } = useSession()
  const [defaults, setDefaults] = useAddDefaults()
  const { data: collections } = useQuery(collectionsQuery)
  const target = collections?.find(({ id }) => id === defaults.collectionId) ?? collections?.[0]
  const [isReadingPhoto, setReadingPhoto] = useState(false)

  const addCopy = useAddCopy<{ copy: NewEntry; card: ScannedCard; isCertain: boolean }>((entry, input) =>
    updateSession((session) => ({
      rows: withCopy(session.rows, input.card, entry, input.isCertain, input.copy.quantity),
    })),
  )
  const removeCopy = useRemoveCopy<{ copy: ScannedCopy & { quantity?: number } }>(({ copy }) =>
    updateSession((session) => ({ rows: withoutCopy(session.rows, copy, copy.quantity) })),
  )

  const add = ({ printing, isCertain, language }: FoundCard) => {
    const { id, name, setCode, collectorNumber, image, finishes } = printing
    addCopy.mutate({
      card: { id, name, setCode, collectorNumber, image },
      isCertain,
      copy: {
        cardId: id,
        collectionId: target?.id,
        finish: pickFinish(finishes, defaults.finish),
        language: language ?? defaults.language,
        condition: defaults.condition,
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
    /** False until it is known where the cards go. */
    isReady: collections !== undefined,
    target,
    defaults,
    changeDefaults: (patch: Partial<AddDefaults>) => setDefaults({ ...defaults, ...patch }),
    onCard,
    onQuestion,
    close,
    answer(question: Question, candidate: ScanCandidate) {
      close(question)
      add(decide(candidate, question.texts))
    },
    undo: ({ copy }: SessionRow) => removeCopy.mutate({ copy }),
    isUndoing: removeCopy.isPending,
    changeQuantity({ card, copy, isCertain, quantity: before }: SessionRow, quantity: number) {
      if (quantity > before) addCopy.mutate({ card, isCertain, copy: { ...copy, quantity: quantity - before } })
      else if (quantity < before) removeCopy.mutate({ copy: { ...copy, quantity: before - quantity } })
    },
    clear: () => updateSession(() => ({ rows: [] })),
    isReadingPhoto,
    choosePhoto: photoDialog.open,
  }
}
