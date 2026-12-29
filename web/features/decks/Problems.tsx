import { Button } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { useState } from 'react'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { textOf } from '../../i18n.ts'
import { t } from './messages.ts'
import classes from './Problems.module.css'
import { ShowAll } from './ShowAll.tsx'
import { commanderSearch, useDeckUrl } from './useDeckSearch.ts'

const SHORT = 4

type Props = {
  deck: DeckDetail
  /** Also the problems of single cards, when the cards themselves have no room for the text. */
  withCards: boolean
}

export function Problems({ deck, withCards }: Props) {
  const [isOpen, setOpen] = useState(false)
  const { update } = useDeckUrl()
  const problems = deck.problems.filter(({ oracleId }) => withCards || oracleId === null)
  const lacksCommander = needsCommander(deck.format) && !deck.list.some(({ section }) => section === 'commander')
  if (!problems.length) return null
  return (
    <ul className={classes.problems}>
      {problems.slice(0, isOpen ? undefined : SHORT).map(({ kind, message, oracleId }) => (
        <li key={`${message.id} ${oracleId}`}>
          <IconAlertTriangle size={17} aria-hidden />
          <div className={classes.text}>
            {textOf(message)}
            {kind === 'commander' && lacksCommander && (
              <Button variant="default" size="compact-md" onClick={() => update(commanderSearch(deck.format))}>
                {t.findCommander}
              </Button>
            )}
          </div>
        </li>
      ))}
      {problems.length > SHORT && (
        <li>
          <ShowAll count={problems.length} isOpen={isOpen} onToggle={() => setOpen(!isOpen)} />
        </li>
      )}
    </ul>
  )
}
