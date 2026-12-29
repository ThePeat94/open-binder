import { Input, UnstyledButton } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { type CardNames, fullName } from '../format.ts'
import type { CardSummary } from '../shared/api.ts'
import type { Collection } from '../shared/collections.ts'
import { CoverArt } from './CoverArt.tsx'
import classes from './CoverPicker.module.css'
import { t } from './messages.ts'

type Props = {
  /** The collection or the deck. Its chosen card is the first choice, even when it is no longer one of `cards`. */
  owner: Pick<Collection, 'cover' | 'coverCardId'>
  cards: (Pick<CardSummary, 'id' | 'image' | 'colors'> & CardNames)[]
  /** Null leaves the choice to the app. */
  value: string | null
  onChange: (cardId: string | null) => void
  /** Says which card the app takes by itself. */
  automatic: string
}

export function CoverPicker({ owner: { cover, coverCardId }, cards, value, onChange, automatic }: Props) {
  const chosen = cover && coverCardId ? [{ ...cover, id: coverCardId }] : []
  const choices = [...new Map([...chosen, ...cards].map((card) => [card.id, card])).values()]
  if (!choices.length) return null
  return (
    <Input.Wrapper label={t.cover} labelElement="div">
      <div className={classes.choices} role="radiogroup" aria-label={t.cover}>
        <Choice isChosen={value === null} onChoose={() => onChange(null)}>
          <span className={classes.automatic}>{automatic}</span>
        </Choice>
        {choices.map((card) => (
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
