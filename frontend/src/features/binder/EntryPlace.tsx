import { IconNotebook } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { binderQuery } from '../../api/binder.ts'
import type { Binder, Entry } from '../../shared/collections.ts'
import classes from './EntryPlace.module.css'
import { t } from './messages.ts'
import { describePlace, findPlaces } from './places.ts'

const toPlaces = (binder: Binder) => ({ places: findPlaces(binder), eachCopy: binder.eachCopy })

/** Where the copies are in the real binder. */
export function EntryPlace({ entry }: { entry: Entry }) {
  const { data, isError } = useQuery({ ...binderQuery(entry.collectionId), select: toPlaces })
  if (isError) return null
  const places = data?.places.get(entry.id)
  const [place] = places ?? []
  const isInHand = entry.toSort === entry.quantity
  if (!place) return <span className={classes.place}>{places && t.onlyForBulk}</span>
  const more = data?.eachCopy ? 0 : entry.quantity - 1
  return (
    <span className={classes.place}>
      <IconNotebook size={17} aria-hidden />
      <span>
        <Link
          to="/collections/$collectionId/binder"
          params={{ collectionId: String(entry.collectionId) }}
          search={{ at: entry.cardId }}
        >
          {describePlace(place)}
        </Link>
        {isInHand && ` (${t.notThereYet})`}
        {more > 0 && (
          <>
            , <span className={classes.more}>{t.forBulk(more)}</span>
          </>
        )}
      </span>
    </span>
  )
}
