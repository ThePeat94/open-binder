import { Link } from '@tanstack/react-router'
import type { SetInfo } from '../../../shared/api.ts'
import { formatCount } from '../../format.ts'
import { t } from './messages.ts'
import { shortName } from './releases.ts'
import classes from './SetLinks.module.css'
import { SetProgress } from './SetProgress.tsx'

type Props = {
  sets: SetInfo[]
  /** Shows the names beside the codes. */
  named?: boolean
  /** What a search has found. These sets always show their name. */
  hits?: SetInfo[]
}

/** Sets of one release as small links with their code and, once there is a card, how full they are. */
export const SetLinks = ({ sets, named = false, hits = [] }: Props) => (
  <ul className={classes.links}>
    {sets.map((set) => {
      const { code, name, owned, cards } = set
      const isHit = hits.includes(set)
      const progress = owned > 0 ? [t.progress(owned, cards)] : []
      return (
        <li key={code}>
          <Link
            className={classes.link}
            to="/sets/$code"
            params={{ code }}
            data-started={owned > 0 || undefined}
            data-hit={isHit || undefined}
            aria-label={[name, code.toUpperCase(), ...progress].join(', ')}
          >
            <strong>{code.toUpperCase()}</strong>
            {(named || isHit) && <span className={classes.name}>{shortName(set)}</span>}
            {owned > 0 && (
              <>
                <span className="numbers">
                  {formatCount(owned)}/{formatCount(cards)}
                </span>
                <span className={classes.bar}>
                  <SetProgress set={set} />
                </span>
              </>
            )}
          </Link>
        </li>
      )
    })}
  </ul>
)
