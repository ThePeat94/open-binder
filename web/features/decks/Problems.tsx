import { Button } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { textOf } from '../../i18n.ts'
import { t } from './messages.ts'
import classes from './Problems.module.css'
import { COMMANDER_SEARCH, useDeckUrl } from './useDeckSearch.ts'

/** Problems of single cards are shown next to the card. */
export function Problems({ deck }: { deck: DeckDetail }) {
  const { update } = useDeckUrl()
  const problems = deck.problems.filter(({ oracleId }) => oracleId === null)
  const lacksCommander = needsCommander(deck.format) && !deck.list.some(({ section }) => section === 'commander')
  if (!problems.length) return null
  return (
    <ul className={classes.problems}>
      {problems.map(({ kind, message }) => (
        <li key={message.id}>
          <IconAlertTriangle size={17} aria-hidden />
          <span>{textOf(message)}</span>
          {kind === 'commander' && lacksCommander && (
            <Button variant="default" size="compact-md" onClick={() => update(COMMANDER_SEARCH)}>
              {t.findCommander}
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}
