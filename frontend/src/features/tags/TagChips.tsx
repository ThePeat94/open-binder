import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { tagsQuery } from '../../api/tags.ts'
import { Shelf } from '../../components/Shelf.tsx'
import { formatCount } from '../../format.ts'
import { cardsLink } from './links.ts'
import { t } from './messages.ts'
import classes from './TagChips.module.css'

/** The user's tags as a second way to their cards. */
export function TagChips() {
  const tags = useQuery(tagsQuery).data ?? []
  if (tags.length === 0) return null
  return (
    <Shelf title={t.tags} more={{ to: '/collections/tags', label: t.manageTags }}>
      <ul className={classes.chips}>
        {tags.map((tag) => (
          <li key={tag.name}>
            <Link className={classes.chip} {...cardsLink(tag)}>
              <span className={classes.name}>{tag.name}</span>
              <span className={classes.count}>{formatCount(tag.cards || tag.missing)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Shelf>
  )
}
