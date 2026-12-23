import { Button, Group, Text } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import { useState } from 'react'
import type { DeckImportProblem, DeckImportResult } from '../../../shared/decks.ts'
import { useEditDeck } from '../../api/decks.ts'
import { formatCards } from '../../format.ts'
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
      <ul className={classes.problems}>
        {problems.map((problem) => (
          <Problem key={problem.line} deckId={deckId} problem={problem} />
        ))}
      </ul>
      <Group justify="flex-end" className={classes.done}>
        <Button onClick={onDone}>{doneLabel}</Button>
      </Group>
    </>
  )
}

function Problem({ deckId, problem }: { deckId: number; problem: DeckImportProblem }) {
  const { line, text, message, added, suggestion } = problem
  const [isFixed, setFixed] = useState(added)
  const edit = useEditDeck(deckId)
  return (
    <li>
      <span className={`${classes.line} mono`}>{line}</span>
      <span className={classes.text}>
        <strong>{text}</strong>
        <span className={isFixed ? classes.solved : classes.message}>{message}</span>
      </span>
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
    </li>
  )
}
