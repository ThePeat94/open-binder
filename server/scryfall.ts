import { COLORS, type Color } from '../shared/api.ts'

type ImageUris = Partial<Record<'thumb' | 'small' | 'grid' | 'display' | 'normal' | 'large', string>>

type ScryfallFace = {
  oracle_id?: string
  name?: string
  flavor_name?: string
  printed_name?: string
  mana_cost?: string
  cmc?: number
  type_line?: string
  oracle_text?: string
  colors?: string[]
  power?: string
  toughness?: string
  loyalty?: string
  artist?: string
  illustration_id?: string
  image_uris?: ImageUris
}

export type ScryfallCard = ScryfallFace & {
  id: string
  name: string
  layout: string
  lang: string
  set: string
  set_name: string
  set_type: string
  collector_number: string
  released_at: string
  rarity: string
  color_identity: string[]
  finishes: string[]
  games: string[]
  legalities: Record<string, string>
  prices?: Record<string, string | null>
  promo?: boolean
  full_art?: boolean
  border_color?: string
  frame?: string
  frame_effects?: string[]
  image_status?: string
  scryfall_uri?: string
  purchase_uris?: Record<string, string>
  card_faces?: ScryfallFace[]
}

export type CardRow = {
  id: string
  oracle_id: string
  name: string
  search_name: string
  is_extra: number
  set_code: string
  set_name: string
  collector_number: string
  released_at: string
  rarity: string
  mana_cost: string
  cmc: number
  type_line: string
  oracle_text: string
  colors: number
  color_identity: number
  power: string | null
  toughness: string | null
  loyalty: string | null
  artist: string | null
  finishes: string
  legalities: string
  image_grid: string | null
  image_front: string | null
  image_back: string | null
  eur: number | null
  eur_foil: number | null
  eur_etched: number | null
  scryfall_url: string | null
  cardmarket_url: string | null
  preference: string
  illustration_id: string | null
  look: string | null
  image_thumb: string | null
  flavor_name: string | null
  search_flavor: string
}

const EXTRA_LAYOUTS = new Set([
  'token',
  'double_faced_token',
  'emblem',
  'art_series',
  'front_card',
  'planar',
  'scheme',
  'vanguard',
])
const EXTRA_SET_TYPES = new Set(['token', 'memorabilia', 'minigame'])

export function colorMask(colors: Iterable<string>): number {
  let mask = 0
  for (const color of colors) {
    const bit = COLORS.indexOf(color as Color)
    if (bit >= 0) mask |= 1 << bit
  }
  return mask
}

export function colorsFromMask(mask: number): Color[] {
  return COLORS.filter((_, bit) => mask & (1 << bit))
}

export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll('æ', 'ae')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function toCardRow(card: ScryfallCard): CardRow | null {
  if (!card.games.includes('paper')) return null
  const faces = card.card_faces ?? []
  const front = faces[0]
  const oracleId = card.oracle_id ?? front?.oracle_id
  if (!oracleId) return null

  const joined = (field: 'mana_cost' | 'type_line' | 'oracle_text', separator: string) =>
    card[field] ||
    faces
      .map((face) => face[field])
      .filter(Boolean)
      .join(separator)
  const frontImages = card.image_uris ?? front?.image_uris
  const backImages = card.image_uris ? undefined : faces[1]?.image_uris
  const price = (key: string) => {
    const value = card.prices?.[key]
    return value ? Number(value) : null
  }
  const hasRealImage = card.image_status !== 'missing' && card.image_status !== 'placeholder'
  const flavorName = flavorNameOf(card)
  const isPlain = !card.promo && !card.full_art && card.border_color !== 'borderless' && card.set_type !== 'promo'

  return {
    id: card.id,
    oracle_id: oracleId,
    name: card.name,
    search_name: normalizeName(card.name),
    is_extra: EXTRA_LAYOUTS.has(card.layout) || EXTRA_SET_TYPES.has(card.set_type) ? 1 : 0,
    set_code: card.set,
    set_name: card.set_name,
    collector_number: card.collector_number,
    released_at: card.released_at,
    rarity: card.rarity,
    mana_cost: joined('mana_cost', ' // '),
    cmc: card.cmc ?? front?.cmc ?? 0,
    type_line: joined('type_line', ' // '),
    oracle_text: joined('oracle_text', '\n//\n'),
    colors: colorMask(card.colors ?? front?.colors ?? []),
    color_identity: colorMask(card.color_identity),
    power: card.power ?? front?.power ?? null,
    toughness: card.toughness ?? front?.toughness ?? null,
    loyalty: card.loyalty ?? front?.loyalty ?? null,
    artist: card.artist ?? front?.artist ?? null,
    finishes: card.finishes.join(','),
    legalities: JSON.stringify(card.legalities),
    image_grid: frontImages?.grid ?? frontImages?.normal ?? null,
    image_front: frontImages?.display ?? frontImages?.large ?? null,
    image_back: backImages?.display ?? backImages?.large ?? null,
    eur: price('eur'),
    eur_foil: price('eur_foil'),
    eur_etched: price('eur_etched'),
    scryfall_url: card.scryfall_uri ?? null,
    cardmarket_url: card.purchase_uris?.cardmarket ?? null,
    preference: `${frontImages ? 1 : 0}${card.lang === 'en' ? 1 : 0}${isPlain ? 1 : 0}${card.released_at}${card.id}`,
    illustration_id: card.illustration_id ?? front?.illustration_id ?? card.id,
    look: lookOf(card),
    image_thumb: hasRealImage ? (frontImages?.thumb ?? frontImages?.small ?? null) : null,
    flavor_name: flavorName,
    search_flavor: normalizeName(flavorName ?? ''),
  }
}

/** What is printed on a card as its name when that is not the name in the rules, as on the Godzilla cards. */
function flavorNameOf(card: ScryfallCard): string | null {
  const printedOn = (side: ScryfallFace) => side.flavor_name ?? (card.lang === 'en' ? side.printed_name : undefined)
  const faces = card.card_faces ?? []
  const name =
    printedOn(card) ?? (faces.some(printedOn) ? faces.map((face) => printedOn(face) ?? face.name).join(' // ') : '')
  return normalizeName(name) === normalizeName(card.name) ? null : name || null
}

const FRAME_LOOK: Record<string, string> = { 1993: 'old', 1997: 'old', future: 'future' }

/** Printings with the same illustration and the same look show the same picture at the same place. */
function lookOf(card: ScryfallCard): string {
  const variant = [
    card.border_color === 'borderless' && 'borderless',
    card.full_art && 'fullart',
    card.frame_effects?.includes('extendedart') && 'extended',
    card.frame_effects?.includes('showcase') && 'showcase',
  ]
  return [FRAME_LOOK[card.frame ?? ''] ?? 'modern', ...variant].filter(Boolean).join(' ')
}
