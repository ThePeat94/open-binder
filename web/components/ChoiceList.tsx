import { UnstyledButton } from '@mantine/core'
import { formatCards } from '../format.ts'
import classes from './ChoiceList.module.css'

type Choice = { id: number; name: string; cards: number; details?: string }
type Props<C extends Choice> = { choices: C[]; onChoose: (choice: C) => void }

/** Collections or decks to choose one from. */
export function ChoiceList<C extends Choice>({ choices, onChoose }: Props<C>) {
  if (choices.length === 0) return null
  return (
    <ul className={classes.list}>
      {choices.map((choice) => (
        <li key={choice.id}>
          <UnstyledButton className={classes.row} onClick={() => onChoose(choice)}>
            <span className={classes.name}>{choice.name}</span>
            {choice.details && <span className={classes.details}>{choice.details}</span>}
            <span className={classes.cards}>{formatCards(choice.cards)}</span>
          </UnstyledButton>
        </li>
      ))}
    </ul>
  )
}
