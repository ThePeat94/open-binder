import { Button, FileButton, Text } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconPhoto } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { NewEntry } from '../../../shared/collections.ts'
import type { ArtworkStatus, ScanCandidate } from '../../../shared/scan/api.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { useAddCopy, useRemoveCopy } from '../../api/scan.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { pickFinish, useAddDefaults } from '../card/useAddDefaults.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { CameraView } from './CameraView.tsx'
import { LatestCard } from './LatestCard.tsx'
import { scanPhoto } from './photo.ts'
import { QuestionBox } from './QuestionBox.tsx'
import { prepareTextReader } from './readText.ts'
import classes from './Scanning.module.css'
import { SessionList } from './SessionList.tsx'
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
import { TargetPicker } from './TargetPicker.tsx'

const FOUND_VIBRATION = 60
const QUESTION_VIBRATION = [40, 80, 40]

export function Scanning({ artworks }: { artworks: ArtworkStatus }) {
  const { rows, questions } = useSession()
  const [defaults, setDefaults] = useAddDefaults()
  const { data: collections } = useQuery(collectionsQuery)
  const target = collections?.find(({ id }) => id === defaults.collectionId) ?? collections?.[0]
  const { selectedId, open, panel } = useCardPanel(rows.map(({ card }) => card.id))
  const isWide = useMediaQuery('(min-width: 62em)', undefined, { getInitialValueInEffect: false })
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
  const changeQuantity = ({ card, copy, isCertain, quantity: before }: SessionRow, quantity: number) => {
    if (quantity > before) addCopy.mutate({ card, isCertain, copy: { ...copy, quantity: quantity - before } })
    else if (quantity < before) removeCopy.mutate({ copy: { ...copy, quantity: before - quantity } })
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
  const answer = (question: Question, candidate: ScanCandidate) => {
    close(question)
    add(decide(candidate, question.texts))
  }

  const readPhoto = async (file: File | null) => {
    if (!file) return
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
  useEffect(() => {
    prepareTextReader().catch((error) => console.warn('The text recognition did not start.', error))
  }, [])

  const [question] = questions
  const [latest] = rows
  return (
    <AppFrame
      header={
        <TargetPicker target={target} values={defaults} onChange={(patch) => setDefaults({ ...defaults, ...patch })} />
      }
      aside={panel}
    >
      <div className={classes.page}>
        <div className={classes.camera}>
          <CameraView
            isWanted={collections !== undefined && (isWide === true || selectedId === '')}
            onCard={onCard}
            onQuestion={onQuestion}
          />
          <div className={classes.bar}>
            <Text size="sm" c="dimmed">
              {artworks.state === 'running'
                ? `Kartenbilder werden noch eingelesen: ${artworks.percent} %`
                : 'Wird es unscharf, geh etwas weiter weg.'}
            </Text>
            <FileButton accept="image/*" onChange={(file) => void readPhoto(file)}>
              {(props) => (
                <Button
                  {...props}
                  h={40}
                  variant="default"
                  leftSection={<IconPhoto size={16} />}
                  loading={isReadingPhoto}
                >
                  Foto auswählen
                </Button>
              )}
            </FileButton>
          </div>
        </div>
        <div className={classes.results}>
          {question && (
            <QuestionBox
              key={question.id}
              question={question}
              count={questions.length}
              onAnswer={(candidate) => answer(question, candidate)}
              onDismiss={() => close(question)}
            />
          )}
          <LatestCard row={latest} onUndo={(row) => removeCopy.mutate(row)} isUndoing={removeCopy.isPending} />
          {rows.length > 0 && (
            <SessionList
              rows={rows}
              selectedId={selectedId}
              onOpen={open}
              onChange={changeQuantity}
              onClear={() => updateSession(() => ({ rows: [] }))}
            />
          )}
        </div>
      </div>
    </AppFrame>
  )
}
