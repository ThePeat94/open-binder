import { Title, UnstyledButton } from '@mantine/core'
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
    <section aria-label="Unsicher erkannt">
      <div className={classes.head}>
        <Title order={2} size="h5">
          Welche Karte ist das?
          {count > 1 && <span className={classes.count}> Noch {count} offen</span>}
        </Title>
        <UnstyledButton className={classes.dismiss} onClick={onDismiss}>
          Keine davon
        </UnstyledButton>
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
