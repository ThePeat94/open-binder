import { useEffect, useRef } from 'react'
import classes from './Dividers.module.css'
import { t } from './messages.ts'

type Props = {
  groups: { label: string; color?: string | undefined; progress?: string | undefined; page: number }[]
  /** The last page that is open. */
  lastPage: number
  onChoose: (page: number) => void
}

/** The tabs that stick out of the binder. */
export function Dividers({ groups, lastPage, onChoose }: Props) {
  const list = useRef<HTMLElement>(null)
  const current = groups.findLastIndex(({ page }) => page <= lastPage)
  useEffect(() => {
    list.current?.children[current]?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [current])
  return (
    <nav ref={list} className={classes.dividers} aria-label={t.groups}>
      {groups.map(({ label, color, progress, page }, index) => (
        <button
          key={label}
          type="button"
          aria-current={index === current ? 'true' : undefined}
          onClick={() => onChoose(page)}
        >
          {color && <span className={classes.mark} style={{ background: color }} />}
          {label}
          {progress && <span className={`${classes.progress} numbers`}>{progress}</span>}
        </button>
      ))}
    </nav>
  )
}
