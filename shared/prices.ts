import { z } from 'zod'
import type { CardSummary } from './api.ts'
import type { Finish } from './collections.ts'
import type { Message } from './messages.ts'

export const MOVER_PERIODS = [7, 30, 90] as const
export type MoverPeriod = (typeof MOVER_PERIODS)[number]

export const valueSearchSchema = z.object({ collection: z.coerce.number().int().optional() })
export type ValueSearch = z.infer<typeof valueSearchSchema>

export const moversSearchSchema = z.object({
  collection: z.coerce.number().int().optional(),
  days: z.coerce.number().pipe(z.literal(MOVER_PERIODS)).default(7),
  by: z.enum(['percent', 'amount']).default('percent'),
  /** In euros. Cards that were cheaper than this on both days are left out. */
  min: z.coerce.number().min(0).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
})
export type MoversSearch = z.infer<typeof moversSearchSchema>

export type PriceHistory = {
  /** ISO dates of all days with recorded prices since the card got its first one. Other days are unknown. */
  days: string[]
  /** One price per day and finish, `null` when there was none on that day. */
  series: { finish: Finish; prices: (number | null)[] }[]
}

/** What the cards of today's collection cost on earlier days, no matter when they were added. */
export type ValueHistory = {
  days: string[]
  values: number[]
  cards: number
  /** Cards without a current price. They are not part of the values. */
  unpriced: number
}

export type PriceMover = {
  card: CardSummary
  finish: Finish
  quantity: number
  before: number
  now: number
  /** For one copy, in euros. */
  change: number
  percent: number
}

export type PriceMovers = {
  /** The compared days, `null` while there is only one. They can differ from the asked period when days are missing. */
  from: string | null
  to: string | null
  gains: PriceMover[]
  losses: PriceMover[]
}

export type PriceBackfillStatus = {
  state: 'idle' | 'running' | 'failed'
  percent: number
  error: Message | null
  /** First day with prices. */
  from: string | null
  /** Days without prices in the 90 days before the latest one. */
  missingDays: number
}
