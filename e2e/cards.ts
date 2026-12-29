type Images = Partial<Record<'thumb' | 'grid' | 'display', string>>

type ScryfallFace = {
  oracle_id?: string
  name?: string
  flavor_name?: string
  mana_cost?: string
  cmc?: number
  type_line?: string
  oracle_text?: string
  colors?: string[]
  power?: string
  toughness?: string
  artist?: string
  illustration_id?: string
  image_uris?: Images
}

/** The part of a card in the file from Scryfall that the tests need. */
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
  prices: { eur?: string | null; eur_foil?: string | null }
  frame?: string
  border_color?: string
  card_faces?: ScryfallFace[]
}

let counter = 0

export function scryfallCard(overrides: Partial<ScryfallCard> = {}): ScryfallCard {
  counter += 1
  const id = `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`
  return {
    id,
    oracle_id: `oracle-${overrides.name ?? counter}`,
    name: `Test Card ${counter}`,
    layout: 'normal',
    lang: 'en',
    set: 'tst',
    set_name: 'Test Set',
    set_type: 'expansion',
    collector_number: String(counter),
    released_at: '2024-01-01',
    rarity: 'common',
    mana_cost: '{1}',
    cmc: 1,
    type_line: 'Artifact',
    oracle_text: '',
    colors: [],
    color_identity: [],
    finishes: ['nonfoil', 'foil'],
    games: ['paper'],
    legalities: { modern: 'legal', commander: 'legal' },
    prices: { eur: null, eur_foil: null },
    image_uris: {
      grid: `https://cards.scryfall.io/grid/${id}.webp`,
      display: `https://cards.scryfall.io/display/${id}.webp`,
    },
    ...overrides,
  }
}

const legal = (...formats: string[]) => Object.fromEntries(formats.map((format) => [format, 'legal']))

const bolt = {
  name: 'Lightning Bolt',
  mana_cost: '{R}',
  cmc: 1,
  type_line: 'Instant',
  oracle_text: 'Lightning Bolt deals 3 damage to any target.',
  colors: ['R'],
  color_identity: ['R'],
  legalities: legal('modern', 'legacy', 'commander', 'pauper'),
  artist: 'Christopher Moeller',
}

/** Two printings of Lightning Bolt, some other cards and a token. Every test starts with them. */
export const SAMPLE_CARDS: ScryfallCard[] = [
  scryfallCard({
    ...bolt,
    set: 'lea',
    set_name: 'Limited Edition Alpha',
    released_at: '1993-08-05',
    prices: { eur: '412.50' },
  }),
  scryfallCard({
    ...bolt,
    set: 'clu',
    set_name: 'Ravnica: Clue Edition',
    released_at: '2024-02-23',
    rarity: 'uncommon',
    prices: { eur: '0.89', eur_foil: '1.40' },
  }),
  scryfallCard({
    name: 'Lim-Dûl the Necromancer',
    mana_cost: '{5}{B}{B}',
    cmc: 7,
    type_line: 'Legendary Creature — Human Wizard',
    oracle_text: 'Whenever a creature an opponent controls dies, you may pay {1}{B}.',
    colors: ['B'],
    color_identity: ['B'],
    rarity: 'mythic',
    power: '4',
    toughness: '4',
    set: 'tsp',
    set_name: 'Time Spiral',
    released_at: '2006-10-06',
    legalities: legal('modern', 'commander'),
    prices: { eur: null, eur_foil: '6.20' },
  }),
  scryfallCard({
    name: 'Bloodbraid Elf',
    mana_cost: '{2}{R}{G}',
    cmc: 4,
    type_line: 'Creature — Elf Berserker',
    oracle_text: 'Haste\nCascade',
    colors: ['R', 'G'],
    color_identity: ['R', 'G'],
    rarity: 'uncommon',
    power: '3',
    toughness: '2',
    set: 'arb',
    set_name: 'Alara Reborn',
    released_at: '2009-04-30',
    legalities: legal('modern', 'commander'),
    prices: { eur: '0.35' },
  }),
  scryfallCard({
    name: 'Sol Ring',
    mana_cost: '{1}',
    cmc: 1,
    type_line: 'Artifact',
    oracle_text: '{T}: Add {C}{C}.',
    rarity: 'uncommon',
    set: 'blc',
    set_name: 'Bloomburrow Commander',
    released_at: '2024-08-02',
    legalities: { ...legal('commander'), vintage: 'restricted', legacy: 'banned' },
    prices: { eur: '1.10' },
  }),
  scryfallCard({
    name: 'Delver of Secrets // Insectile Aberration',
    layout: 'transform',
    mana_cost: undefined,
    cmc: 1,
    type_line: 'Creature — Human Wizard // Creature — Human Insect',
    oracle_text: undefined,
    colors: undefined,
    color_identity: ['U'],
    rarity: 'uncommon',
    set: 'isd',
    set_name: 'Innistrad',
    released_at: '2011-09-30',
    legalities: legal('modern', 'legacy', 'commander', 'pauper'),
    prices: { eur: '0.60', eur_foil: '18.00' },
    image_uris: undefined,
    card_faces: [
      {
        name: 'Delver of Secrets',
        mana_cost: '{U}',
        type_line: 'Creature — Human Wizard',
        oracle_text: 'At the beginning of your upkeep, look at the top card of your library.',
        colors: ['U'],
        power: '1',
        toughness: '1',
        image_uris: {
          grid: 'https://cards.scryfall.io/grid/front.webp',
          display: 'https://cards.scryfall.io/display/front.webp',
        },
      },
      {
        name: 'Insectile Aberration',
        mana_cost: '',
        type_line: 'Creature — Human Insect',
        oracle_text: 'Flying',
        colors: ['U'],
        power: '3',
        toughness: '2',
        image_uris: {
          grid: 'https://cards.scryfall.io/grid/back.webp',
          display: 'https://cards.scryfall.io/display/back.webp',
        },
      },
    ],
  }),
  scryfallCard({
    name: 'Goblin',
    layout: 'token',
    mana_cost: '',
    cmc: 0,
    type_line: 'Token Creature — Goblin',
    colors: ['R'],
    color_identity: ['R'],
    power: '1',
    toughness: '1',
    set: 'tdom',
    set_name: 'Dominaria Tokens',
    set_type: 'token',
    released_at: '2018-04-27',
    legalities: {},
    prices: { eur: '0.10' },
  }),
]
