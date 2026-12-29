import { z } from 'zod'
import type { Entry, Finish } from './collections.ts'
import type { CardDeck } from './decks.ts'
import type { Message } from './messages.ts'

export const COLORS = ['W', 'U', 'B', 'R', 'G'] as const
export type Color = (typeof COLORS)[number]

export const RARITIES = ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus'] as const
export type Rarity = (typeof RARITIES)[number]

export const FORMATS = [
  'standard',
  'pioneer',
  'modern',
  'legacy',
  'vintage',
  'commander',
  'pauper',
  'paupercommander',
  'brawl',
  'oathbreaker',
  'premodern',
  'oldschool',
] as const
export type Format = (typeof FORMATS)[number]
export const FORMAT_LABEL: Record<Format, string> = {
  standard: 'Standard',
  pioneer: 'Pioneer',
  modern: 'Modern',
  legacy: 'Legacy',
  vintage: 'Vintage',
  commander: 'Commander',
  pauper: 'Pauper',
  paupercommander: 'Pauper Commander',
  brawl: 'Brawl',
  oathbreaker: 'Oathbreaker',
  premodern: 'Premodern',
  oldschool: 'Old School',
}

export const SORTS = ['name', 'cmc', 'price', 'released', 'number'] as const
export type Sort = (typeof SORTS)[number]

const flag = z.stringbool().default(false)

export const cardSearchSchema = z.object({
  q: z.string().max(500).default(''),
  sort: z.enum(SORTS).default('name'),
  desc: flag,
  prints: flag,
  /** Shows the printing that this deck has or should get, instead of one from the newest set. */
  deck: z.coerce.number().int().optional(),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(60),
})
export type CardSearch = z.infer<typeof cardSearchSchema>

export type CardSummary = {
  id: string
  oracleId: string
  name: string
  /** The name printed on the card when it is another one, for example "Godzilla, King of the Monsters". */
  flavorName: string | null
  manaCost: string
  typeLine: string
  oracleText: string
  rarity: Rarity
  setCode: string
  setName: string
  collectorNumber: string
  colors: Color[]
  finishes: Finish[]
  image: string | null
  price: number | null
  printings: number
  /** Copies in all collections: of this printing when printings are listed one by one, otherwise of the card. */
  owned: number
}

/** The card whose art stands for a collection or a deck. */
export type Cover = { cardId: string; name: string; artist: string | null; image: string | null; colors: Color[] }

export type CardPage = { total: number; cards: CardSummary[] }

export type Printing = {
  id: string
  flavorName: string | null
  setCode: string
  setName: string
  collectorNumber: string
  releasedAt: string
  rarity: Rarity
  finishes: Finish[]
  eur: number | null
  eurFoil: number | null
  eurEtched: number | null
  owned: number
}

export type CardDetail = Printing & {
  oracleId: string
  name: string
  manaCost: string
  typeLine: string
  oracleText: string
  colors: Color[]
  power: string | null
  toughness: string | null
  loyalty: string | null
  artist: string | null
  legalities: Record<string, string>
  images: string[]
  scryfallUrl: string | null
  cardmarketUrl: string | null
  printings: Printing[]
  tags: string[]
  /** Entries of every printing of this card. */
  entries: Entry[]
  decks: CardDeck[]
}

export type SetInfo = {
  code: string
  name: string
  releasedAt: string
  /** The main set that came out together with this one. It can be this set itself or one without printed cards. */
  release: { code: string; name: string; releasedAt: string }
  cards: number
  owned: number
  /** The most valuable card that is owned from this set. */
  cover: Cover | null
}

export type ImportStatus = {
  state: 'idle' | 'running' | 'failed'
  percent: number
  error: Message | null
  cards: number
  dataFrom: string | null
}
