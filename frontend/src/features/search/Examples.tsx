import { UnstyledButton } from '@mantine/core'
import classes from './Examples.module.css'
import { t } from './messages.ts'

/** Searches to start with. They also show what the search field understands besides names. */
export function Examples({ onChoose }: { onChoose: (query: string) => void }) {
  return (
    <div className={classes.examples}>
      <span className={classes.label} id="search-examples">
        {t.forExample}
      </span>
      <ul className={classes.list} aria-labelledby="search-examples">
        {t.examples.map(({ label, query }) => (
          <li key={query}>
            <UnstyledButton className={classes.example} onClick={() => onChoose(query)}>
              {label}
            </UnstyledButton>
          </li>
        ))}
      </ul>
    </div>
  )
}
