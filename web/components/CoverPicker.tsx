import { Input, UnstyledButton } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { CardSummary } from '../../shared/api.ts'
import { type CardNames, fullName } from '../format.ts'
import { CoverArt } from './CoverArt.tsx'
import classes from './CoverPicker.module.css'
import { t } from './messages.ts'

type Props = {
  /** Printings to choose from, every one of them once. */
  cards: (Pick<CardSummary, 'id' | 'image' | 'colors'> & CardNames)[]
  /** Null leaves the choice to the app. */
  value: string | null
  onChange: (cardId: string | null) => void
  /** Says which card the app takes by itself. */
  automatic: string
}

export function CoverPicker({ cards, value, onChange, automatic }: Props) {
  return (
    <Input.Wrapper label={t.cover} labelElement="div">
      <div className={classes.choices} role="radiogroup" aria-label={t.cover}>
        <Choice isChosen={value === null} onChoose={() => onChange(null)}>
          <span className={classes.automatic}>{automatic}</span>
        </Choice>
        {cards.map((card) => (
          <Choice key={card.id} isChosen={value === card.id} label={fullName(card)} onChoose={() => onChange(card.id)}>
            <CoverArt cover={card} />
          </Choice>
        ))}
      </div>
    </Input.Wrapper>
  )
}

type ChoiceProps = { isChosen: boolean; label?: string; onChoose: () => void; children: ReactNode }

const Choice = ({ isChosen, label, onChoose, children }: ChoiceProps) => (
  <UnstyledButton
    role="radio"
    aria-checked={isChosen}
    aria-label={label}
    title={label}
    className={classes.choice}
    onClick={onChoose}
  >
    {children}
    {isChosen && (
      <span className={classes.check}>
        <IconCheck size={14} stroke={3} aria-hidden />
      </span>
    )}
  </UnstyledButton>
)
