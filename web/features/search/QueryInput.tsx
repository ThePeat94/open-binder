import { ActionIcon, Kbd } from '@mantine/core'
import { useDebouncedCallback } from '@mantine/hooks'
import { IconSearch, IconX } from '@tabler/icons-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { parseQuery } from '../../../shared/query.ts'
import { textOf } from '../../i18n.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { t } from './messages.ts'
import classes from './QueryInput.module.css'

type Props = { value: string; onChange: (value: string) => void; placeholder?: string }

export function QueryInput({ value, onChange, placeholder = t.searchExample }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(value)
  const lastSent = useRef(value)
  const highlightRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (value === lastSent.current) return
    lastSent.current = value
    setDraft(value)
  }, [value])

  useShortcuts({ '/': () => inputRef.current?.focus() })

  const send = (next: string) => {
    lastSent.current = next
    onChange(next)
  }
  const sendLater = useDebouncedCallback(send, 200)
  const problem = parseQuery(draft).find((term) => term.problem)?.problem

  const syncScroll = () => {
    if (highlightRef.current && inputRef.current) highlightRef.current.scrollLeft = inputRef.current.scrollLeft
  }

  return (
    <search className={classes.root}>
      <IconSearch className={classes.icon} size={18} aria-hidden />
      <div className={classes.field}>
        <div ref={highlightRef} className={`${classes.highlight} mono`} aria-hidden>
          {highlight(draft)}
        </div>
        <input
          ref={inputRef}
          className={`${classes.input} mono`}
          type="text"
          enterKeyHint="search"
          aria-label={t.searchCards}
          aria-describedby={problem ? 'query-problem' : undefined}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            sendLater(event.target.value)
          }}
          onScroll={syncScroll}
          onSelect={syncScroll}
          onKeyDown={(event) => {
            if (event.key === 'Enter') send(draft)
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur()
          }}
        />
      </div>
      {draft ? (
        <ActionIcon
          size="md"
          aria-label={t.clearSearch}
          onClick={() => {
            setDraft('')
            send('')
            inputRef.current?.focus()
          }}
        >
          <IconX size={16} />
        </ActionIcon>
      ) : (
        <Kbd visibleFrom="md">/</Kbd>
      )}
      {problem && (
        <p id="query-problem" className={classes.problem}>
          {textOf(problem)}
        </p>
      )}
    </search>
  )
}

function highlight(query: string): ReactNode[] {
  const parts: ReactNode[] = []
  let position = 0
  for (const term of parseQuery(query)) {
    parts.push(query.slice(position, term.start))
    parts.push(
      <span
        key={term.start}
        className={classes.term}
        data-kind={term.kind}
        data-problem={term.problem ? '' : undefined}
      >
        <span className={classes.key}>{query.slice(term.start, term.valueStart)}</span>
        {query.slice(term.valueStart, term.end)}
      </span>,
    )
    position = term.end
  }
  parts.push(query.slice(position))
  return parts
}
