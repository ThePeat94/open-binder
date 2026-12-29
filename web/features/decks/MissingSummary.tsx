import type { DeckSummary } from '../../../shared/decks.ts'
import { describeMissing } from './describe.ts'
import classes from './MissingSummary.module.css'
import { useComparison } from './useComparison.ts'

/** Shows nothing unless decks are compared with the collection. */
export function MissingSummary({ deck: { cards, missing } }: { deck: DeckSummary }) {
  const [isCompared] = useComparison()
  if (!isCompared || cards === 0) return null
  return <span className={missing.cards > 0 ? classes.missing : classes.complete}>{describeMissing(missing)}</span>
}
