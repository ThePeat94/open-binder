import { UnstyledButton } from '@mantine/core'
import type { CollectionColor } from '../../shared/collections.ts'
import { formatCards } from '../format.ts'
import classes from './ChoiceList.module.css'
import { CollectionMark } from './CollectionMark.tsx'

type Choice = { id: number; name: string; cards: number; details?: string; color?: CollectionColor }
type Props<C extends Choice> = { choices: C[]; onChoose: (choice: C) => void }

/** Collections or decks to choose one from. */
export function ChoiceList<C extends Choice>({ choices, onChoose }: Props<C>) {
  if (choices.length === 0) return null
  return (
    <ul className={classes.list}>
      {choices.map((choice) => (
        <li key={choice.id}>
          <UnstyledButton className={classes.row} onClick={() => onChoose(choice)}>
            <span className={classes.choice}>
              {choice.color && <CollectionMark color={choice.color} />}
              <span className={classes.name}>{choice.name}</span>
            </span>
            {choice.details && <span className={classes.details}>{choice.details}</span>}
            <span className={classes.cards}>{formatCards(choice.cards)}</span>
          </UnstyledButton>
        </li>
      ))}
    </ul>
  )
}
