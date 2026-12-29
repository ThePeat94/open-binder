import { Link, useLocation } from '@tanstack/react-router'
import { t } from './messages.ts'
import { TABS } from './navigation.ts'
import { ScannedCount } from './ScannedCount.tsx'
import classes from './Tabs.module.css'

/** The navigation on phones. */
export function Tabs() {
  const isInSets = useLocation({ select: ({ pathname }) => pathname.startsWith('/sets') })
  return (
    <nav aria-label={t.areas} className={classes.tabs}>
      {TABS.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className={classes.tab}
          data-main={to === '/scan' || undefined}
          activeOptions={{ exact: to === '/', includeSearch: false }}
          {...(isInSets && to === '/cards' && { 'data-status': 'active', 'aria-current': true })}
        >
          <span className={classes.icon}>
            <Icon size={to === '/scan' ? 25 : 22} stroke={1.8} aria-hidden />
          </span>
          {label}
          {to === '/scan' && (
            <span className={classes.scanned}>
              <ScannedCount />
            </span>
          )}
        </Link>
      ))}
    </nav>
  )
}
