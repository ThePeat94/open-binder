import { Title, UnstyledButton } from '@mantine/core'
import type { ScanCandidate } from '../../../shared/scan/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { CardName } from '../../components/CardName.tsx'
import { t } from './messages.ts'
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
    <section aria-label={t.unsure}>
      <div className={classes.head}>
        <Title order={2} size="h5">
          {t.whichCard}
          {count > 1 && <span className={classes.count}> {t.questionsLeft(count)}</span>}
        </Title>
        <UnstyledButton className={classes.dismiss} onClick={onDismiss}>
          {t.noneOfThese}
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
                  <span className={classes.name}>
                    <CardName card={card} />
                  </span>
                </UnstyledButton>
              </li>
            )
          )
        })}
      </ul>
    </section>
  )
}
