import { Button } from '@mantine/core'
import { Link } from '@tanstack/react-router'
import { formatCards } from '../../format.ts'
import type { Collection } from '../../shared/collections.ts'
import { t } from './messages.ts'
import classes from './WaitingCards.module.css'

/** Leads to the list, as long as new cards are not in the binder yet. */
export function WaitingCards({ collection: { id, toSort } }: { collection: Collection }) {
  if (toSort === 0) return null
  return (
    <div className={classes.waiting}>
      <p>{toSort === 1 ? t.waitingOne : t.waiting(formatCards(toSort))}</p>
      <Button
        renderRoot={(props) => (
          <Link {...props} to="/collections/$collectionId/sort" params={{ collectionId: String(id) }} />
        )}
      >
        {t.putAway}
      </Button>
    </div>
  )
}
