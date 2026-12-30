import { Button, Text } from '@mantine/core'
import { useEffect, useState } from 'react'
import { formatCards } from '../../format.ts'
import { t } from './messages.ts'
import { totalsOf } from './rows.ts'
import type { Pile } from './session.ts'
import { describePile } from './usePiles.ts'
import classes from './WaitingPile.module.css'

type Props = { pile: Pile; isSending: boolean; onSend: () => void }

/** Usually the answer is there before anybody could read this. */
const HIDDEN_FOR = 300

/** Cards that have left the list, but nobody knows if the server has them. */
export function WaitingPile({ pile, isSending, onSend }: Props) {
  const [isHidden, setHidden] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setHidden(false), HIDDEN_FOR)
    return () => clearTimeout(timer)
  }, [])
  if (isHidden) return null
  const { rows, to, isUndone } = pile
  const onTheWay = (isUndone ? t.onTheWayBack : t.onTheWay)(formatCards(totalsOf(rows).cards), to.name)
  return (
    <div className={classes.pile}>
      <Text size="sm">{isSending ? onTheWay : `${describePile(pile)} ${t.tryAgainHere}`}</Text>
      <Button loading={isSending} onClick={onSend}>
        {t.tryAgain}
      </Button>
    </div>
  )
}
