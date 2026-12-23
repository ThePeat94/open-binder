import { Button, Text, Title, UnstyledButton } from '@mantine/core'
import type { ScanCandidate } from '../../../shared/scan/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import classes from './QuestionBox.module.css'
import type { Question } from './scanner.ts'

type Props = {
  question: Question
  count: number
  onAnswer: (candidate: ScanCandidate) => void
  onDismiss: () => void
}

export function QuestionBox({ question, count, onAnswer, onDismiss }: Props) {
  return (
    <section className={classes.box} aria-label="Unsicher erkannt">
      <div className={classes.head}>
        <div>
          <Title order={2} size="h5">
            Welche Karte ist das?
          </Title>
          <Text size="sm" c="dimmed">
            {count > 1 ? `Nicht sicher erkannt, noch ${count} offen` : 'Nicht sicher erkannt'}
          </Text>
        </div>
        <Button h={40} variant="default" onClick={onDismiss}>
          Keine davon
        </Button>
      </div>
      <ul className={classes.candidates}>
        {question.candidates.map((candidate) => {
          const [card] = candidate.printings
          return (
            card && (
              <li key={candidate.oracleId}>
                <UnstyledButton className={classes.candidate} onClick={() => onAnswer(candidate)}>
                  <CardImage src={card.image} card={card} />
                  <span className={classes.name}>{candidate.name}</span>
                </UnstyledButton>
              </li>
            )
          )
        })}
      </ul>
    </section>
  )
}
