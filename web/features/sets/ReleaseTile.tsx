import { Link } from '@tanstack/react-router'
import { CoverArt } from '../../components/CoverArt.tsx'
import { formatCount } from '../../format.ts'
import { t } from './messages.ts'
import classes from './ReleaseTile.module.css'
import type { Release } from './releases.ts'
import { SetLinks } from './SetLinks.tsx'
import { SetProgress } from './SetProgress.tsx'

/** A release that has cards in the collection. The large part is about its main set. */
export function ReleaseTile({ release: { name, main, others, hits } }: { release: Release }) {
  return (
    <div className={classes.tile}>
      <Link className={classes.main} to="/sets/$code" params={{ code: main.code }}>
        <span className={classes.art}>
          <CoverArt cover={main.cover ?? others.find(({ cover }) => cover)?.cover ?? null} />
        </span>
        <span className={classes.progress}>
          <SetProgress set={main} />
        </span>
        <span className={classes.name}>{name}</span>
        <span className={classes.details}>
          <strong>{formatCount(main.owned)}</strong> {t.ofCards(formatCount(main.cards))}
          <span className={classes.code}>{main.code.toUpperCase()}</span>
        </span>
      </Link>
      {others.length > 0 && (
        <div className={classes.others}>
          <SetLinks sets={others} hits={hits} />
        </div>
      )}
    </div>
  )
}
