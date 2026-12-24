import { Button, Text } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import { useState } from 'react'
import type { DeckImportProblem, DeckImportResult } from '../../../shared/decks.ts'
import { useEditDeck } from '../../api/decks.ts'
import { DialogActions } from '../../components/DialogActions.tsx'
import { ProblemLine, ProblemLines } from '../../components/ProblemLines.tsx'
import { formatCards } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import { describeEdit } from './describe.ts'
import classes from './ImportProblems.module.css'

type Props = { deckId: number; result: DeckImportResult; doneLabel: string; onDone: () => void }

export function ImportProblems({ deckId, result: { added, problems }, doneLabel, onDone }: Props) {
  return (
    <>
      <Text fw={700}>{formatCards(added)} hinzugefügt</Text>
      <Text mt="xs">
        {problems.length === 1 ? 'Eine Zeile solltest du prüfen:' : `${problems.length} Zeilen solltest du prüfen:`}
      </Text>
      <ProblemLines>
        {problems.map((problem) => (
          <Problem key={problem.line} deckId={deckId} problem={problem} />
        ))}
      </ProblemLines>
      <DialogActions>
        <Button onClick={onDone}>{doneLabel}</Button>
      </DialogActions>
    </>
  )
}

function Problem({ deckId, problem }: { deckId: number; problem: DeckImportProblem }) {
  const { line, text, message, added, suggestion } = problem
  const [isFixed, setFixed] = useState(added)
  const edit = useEditDeck(deckId)
  return (
    <ProblemLine line={line} text={text} message={textOf(message)} isSolved={isFixed}>
      {isFixed ? (
        <IconCheck size={18} role="img" aria-label="Im Deck" />
      ) : (
        suggestion && (
          <Button
            variant="default"
            classNames={{ root: classes.suggestion, label: classes.suggestionLabel }}
            loading={edit.isPending}
            onClick={() => {
              const { name, ...change } = suggestion
              const message = describeEdit(name, change.quantity)
              edit.mutate({ changes: [change], message }, { onSuccess: () => setFixed(true) })
            }}
          >
            Meintest du „{suggestion.name}“?
          </Button>
        )
      )}
    </ProblemLine>
  )
}
