import { ActionIcon, Kbd } from '@mantine/core'
import { IconSearch, IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useRef } from 'react'
import { setsQuery } from '../../api/cards.ts'
import { textOf } from '../../i18n.ts'
import { findQueryProblem, readTokens } from '../../shared/query.ts'
import { useDraft } from '../../useDraft.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { t } from './messages.ts'
import classes from './QueryInput.module.css'

type Props = { value: string; onChange: (value: string) => void; placeholder?: string }

export function QueryInput({ value, onChange, placeholder = t.searchExample }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { draft, type, leave, set } = useDraft(value, onChange)
  const highlightRef = useRef<HTMLDivElement>(null)

  useShortcuts({ '/': () => inputRef.current?.focus() })

  const { data } = useQuery(setsQuery)
  const sets = data?.map(({ code }) => code)
  const problem = findQueryProblem(draft, sets)

  const syncScroll = () => {
    if (highlightRef.current && inputRef.current) highlightRef.current.scrollLeft = inputRef.current.scrollLeft
  }

  return (
    <search className={classes.root}>
      <IconSearch className={classes.icon} size={18} aria-hidden />
      <div className={classes.field}>
        <div ref={highlightRef} className={`${classes.highlight} mono`} aria-hidden>
          {highlight(draft, sets)}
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
          onChange={(event) => type(event.target.value)}
          onBlur={leave}
          onScroll={syncScroll}
          onSelect={syncScroll}
          onKeyDown={(event) => {
            if (event.key === 'Enter') set(draft)
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur()
          }}
        />
      </div>
      {draft ? (
        <ActionIcon
          size="md"
          aria-label={t.clearSearch}
          onClick={() => {
            set('')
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

function highlight(query: string, sets?: string[]): ReactNode[] {
  const parts: ReactNode[] = []
  let position = 0
  for (const { kind, start, valueStart, end, problem } of readTokens(query, sets)) {
    parts.push(query.slice(position, start))
    parts.push(
      <span key={start} className={classes.term} data-kind={kind} data-problem={problem ? '' : undefined}>
        <span className={classes.key}>{query.slice(start, valueStart)}</span>
        {query.slice(valueStart, end)}
      </span>,
    )
    position = end
  }
  parts.push(query.slice(position))
  return parts
}
