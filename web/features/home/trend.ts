import type { ValueHistory } from '../../../shared/prices.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const PERIOD = 30

/** How much the value changed in the last 30 days, or in the time that is known. Null when nothing worth telling happened. */
export function valueTrend({ days, values }: Pick<ValueHistory, 'days' | 'values'>) {
  const last = days.at(-1)
  const now = values.at(-1)
  if (!last || !now) return null
  const daysAgo = (day: string) => Math.round((Date.parse(last) - Date.parse(day)) / DAY_MS)
  const start = days.findIndex((day) => daysAgo(day) <= PERIOD)
  const before = values[start]
  if (!before) return null
  const percent = (now / before - 1) * 100
  return Math.abs(percent) < 0.1 ? null : { percent, days: daysAgo(days[start] ?? last) }
}
