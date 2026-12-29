import { IconHelp, IconSettings } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { collectionsQuery } from '../api/collections.ts'
import { decksQuery } from '../api/decks.ts'
import { useImport } from '../api/job.ts'
import { formatPercent } from '../format.ts'
import { CollectionMark } from './CollectionMark.tsx'
import { Logo } from './Logo.tsx'
import { ManaDots } from './ManaDots.tsx'
import { t } from './messages.ts'
import { SIDEBAR } from './navigation.ts'
import { ScannedCount } from './ScannedCount.tsx'
import classes from './Sidebar.module.css'

/** Shows labels beside the icons and what is pinned when the window is wide enough, otherwise it becomes a narrow rail. */
export function Sidebar({ onHelp }: { onHelp: () => void }) {
  const { status } = useImport()
  return (
    <div className={classes.sidebar}>
      <Link to="/" className={classes.brand} aria-label="Open Binder">
        <Logo size={30} />
        <span>Open Binder</span>
      </Link>
      <nav aria-label={t.areas} className={classes.links}>
        {SIDEBAR.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={classes.link} activeOptions={{ exact: to === '/', includeSearch: false }}>
            <Icon size={21} stroke={1.8} aria-hidden />
            {label}
            {to === '/scan' && (
              <span className={classes.scanned}>
                <ScannedCount />
              </span>
            )}
          </Link>
        ))}
      </nav>
      <Pinned />
      <div className={classes.end}>
        {status?.state === 'running' && status.cards > 0 && (
          <span className={classes.progress}>{t.updating(formatPercent(status.percent))}</span>
        )}
        <Link to="/settings" className={classes.link}>
          <IconSettings size={21} stroke={1.8} aria-hidden />
          {t.settings}
        </Link>
        <button type="button" className={classes.link} onClick={onHelp}>
          <IconHelp size={21} stroke={1.8} aria-hidden />
          {t.help}
        </button>
      </div>
    </div>
  )
}

function Pinned() {
  const { data: collections = [] } = useQuery(collectionsQuery)
  const { data: decks = [] } = useQuery(decksQuery)
  const pinnedCollections = collections.filter(({ pinned }) => pinned)
  const pinnedDecks = decks.filter(({ pinned, archived }) => pinned && !archived)
  if (pinnedCollections.length + pinnedDecks.length === 0) return null
  return (
    <nav aria-label={t.pinned} className={classes.pinned}>
      <h2>{t.pinned}</h2>
      {pinnedCollections.map(({ id, name, color }) => (
        <Link
          key={id}
          to="/collections/$collectionId"
          params={{ collectionId: String(id) }}
          className={classes.pin}
          activeOptions={{ includeSearch: false }}
        >
          <CollectionMark color={color} />
          <span className={classes.name}>{name}</span>
        </Link>
      ))}
      {pinnedDecks.map(({ id, name, colors }) => (
        <Link
          key={id}
          to="/decks/$deckId"
          params={{ deckId: String(id) }}
          className={classes.pin}
          activeOptions={{ includeSearch: false }}
        >
          <ManaDots colors={colors} />
          <span className={classes.name}>{name}</span>
        </Link>
      ))}
    </nav>
  )
}
