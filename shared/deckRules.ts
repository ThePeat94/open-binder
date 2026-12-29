import type { CardSummary, Color, Format } from './api.ts'
import type { DeckCard, DeckProblem } from './decks.ts'
import type { Message } from './messages.ts'

const MIN_SIZE = 60
const MAX_SIDEBOARD = 15
const COMMANDER_DECK_SIZE: Partial<Record<Format, number>> = {
  commander: 100,
  paupercommander: 100,
  brawl: 100,
  oathbreaker: 60,
}
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

export const needsCommander = (format: Format | null) => format !== null && COMMANDER_DECK_SIZE[format] !== undefined

/** What decides how often a card may be in a deck. */
export type LimitedCard = Pick<DeckCard, 'legality'> & { card: Pick<CardSummary, 'typeLine' | 'oracleText'> }

/** How many copies of a card a deck may have, where all its printings count together. */
export function copyLimit(format: Format | null, printings: LimitedCard[]): number {
  const [first] = printings
  if (!format || !first) return Number.POSITIVE_INFINITY
  if (isRestricted(printings)) return 1
  return ownLimit(first) ?? (needsCommander(format) ? 1 : 4)
}

/** Checks everything except the conditions of companions. Cards under "maybe" do not count. */
export function checkDeck(format: Format | null, list: DeckCard[]): DeckProblem[] {
  const problems = format ? findProblems(format, list) : []
  return [...new Map(problems.map((problem) => [JSON.stringify(problem.message), problem])).values()]
}

function findProblems(format: Format, list: DeckCard[]): DeckProblem[] {
  const cards = list.filter(({ section }) => section !== 'maybe')
  const commanders = cards.filter(({ section }) => section === 'commander')
  const side = cards.filter(({ section }) => section === 'side')
  const size = count(cards) - count(side)
  const exactSize = COMMANDER_DECK_SIZE[format]
  if (exactSize === undefined) {
    return [
      ...(size < MIN_SIZE ? [tooFew(MIN_SIZE - size)] : []),
      ...checkSideboard(side),
      ...commanders.map((card) =>
        problem('commander', { id: 'cannotLeadInFormat', card: title(card), format }, card.card.oracleId),
      ),
      ...checkCopies(format, cards),
      ...cards.flatMap((card) => checkLegality(format, card)),
    ]
  }
  const noMaximum = commanders.some((commander) => /no maximum deck size/.test(rulebreaker(commander)))
  return [
    ...(format === 'oathbreaker' ? checkOathbreakers(commanders) : checkCommanders(format, commanders)),
    ...(size < exactSize ? [tooFew(exactSize - size)] : []),
    ...(size > exactSize && !noMaximum ? [tooMany(size - exactSize)] : []),
    ...checkCompanion(side),
    ...checkCopies(format, cards),
    ...cards
      .filter(({ section }) => format !== 'paupercommander' || section !== 'commander')
      .flatMap((card) => checkLegality(format, card)),
    ...checkIdentity(format, commanders, cards),
  ]
}

const problem = (kind: DeckProblem['kind'], message: Message, oracleId: string | null = null): DeckProblem => ({
  kind,
  message,
  oracleId,
})
const count = (cards: DeckCard[]) => cards.reduce((sum, { quantity }) => sum + quantity, 0)
const title = ({ card }: DeckCard) => card.name.split(' // ')[0] ?? ''
const front = (card: LimitedCard) => card.card.typeLine.split(' // ')[0] ?? ''
const isType = (card: LimitedCard, type: string) => front(card).split(' ').includes(type)
const isBasicLand = (card: LimitedCard) => isType(card, 'Basic') && isType(card, 'Land')
const isRestricted = (printings: LimitedCard[]) => printings.some(({ legality }) => legality === 'restricted')

const tooFew = (missing: number) => problem('size', { id: 'deckTooSmall', missing })
const tooMany = (extra: number) => problem('size', { id: 'deckTooLarge', extra })

function checkSideboard(side: DeckCard[]): DeckProblem[] {
  const cards = count(side)
  if (cards <= MAX_SIDEBOARD) return []
  return [problem('sideboard', { id: 'sideboardTooLarge', cards, limit: MAX_SIDEBOARD })]
}

function checkCompanion(side: DeckCard[]): DeckProblem[] {
  const isCompanion = side.length === 1 && count(side) === 1 && /^Companion —/m.test(side[0]?.card.oracleText ?? '')
  if (!side.length || isCompanion) return []
  return [problem('sideboard', { id: 'onlyCompanion' })]
}

function checkCopies(format: Format, cards: DeckCard[]): DeckProblem[] {
  const byCard = Map.groupBy(cards, ({ card }) => card.oracleId)
  return [...byCard].flatMap(([oracleId, printings]) => {
    const [first] = printings
    if (!first) return []
    const limit = copyLimit(format, printings)
    const copies = count(printings)
    if (copies <= limit) return []
    const message: Message = {
      id: 'tooManyCopies',
      card: title(first),
      copies,
      limit,
      isRestricted: isRestricted(printings),
    }
    return [problem('copies', message, oracleId)]
  })
}

function ownLimit(card: LimitedCard): number | null {
  if (isBasicLand(card)) return Number.POSITIVE_INFINITY
  const amount = card.card.oracleText.match(/deck can have (any number of|up to (\w+)) cards named/)
  if (!amount) return null
  return amount[2] ? NUMBER_WORDS.indexOf(amount[2]) : Number.POSITIVE_INFINITY
}

function checkLegality(format: Format, card: DeckCard): DeckProblem[] {
  const { legality, legalInOtherPrinting } = card
  if (legality === 'legal' || legality === 'restricted') return []
  const id = legality === 'banned' ? 'banned' : legalInOtherPrinting ? 'legalInOtherPrinting' : 'notLegal'
  return [problem('legality', { id, card: title(card), format }, card.card.oracleId)]
}

function checkCommanders(format: Format, commanders: DeckCard[]): DeckProblem[] {
  if (!commanders.length) return [problem('commander', { id: 'noCommander' })]
  if (commanders.length > 2) return [problem('commander', { id: 'tooManyCommanders' })]
  const [first, second] = commanders
  if (first && second && !canPair(first, second)) return [cannotPair(first, second)]
  return commanders
    .filter((card) => !canLead(format, card) && !(second && isType(card, 'Background')))
    .map((card) => problem('commander', { id: 'cannotLead', card: title(card) }, card.card.oracleId))
}

function canLead(format: Format, card: DeckCard): boolean {
  if (format === 'paupercommander') return isType(card, 'Creature') && card.printedAsUncommon
  const isCreature =
    isType(card, 'Creature') || /isn't on the battlefield, it's a 1\/1 \w+ creature/.test(card.card.oracleText)
  const isShip = (isType(card, 'Vehicle') || isType(card, 'Spacecraft')) && card.hasPower
  const isWalker = format === 'brawl' && isType(card, 'Planeswalker')
  if (isType(card, 'Legendary') && (isCreature || isShip || isWalker)) return true
  return /can be your commander\./.test(card.card.oracleText)
}

function checkOathbreakers(commanders: DeckCard[]): DeckProblem[] {
  const isSpell = (card: DeckCard) => isType(card, 'Instant') || isType(card, 'Sorcery')
  const walkers = commanders.filter((card) => isType(card, 'Planeswalker'))
  const spells = commanders.filter(isSpell)
  const others = commanders.filter((card) => !isType(card, 'Planeswalker') && !isSpell(card))
  const [first, second] = walkers
  return [
    ...others.map((card) => problem('commander', { id: 'cannotBeOathbreaker', card: title(card) }, card.card.oracleId)),
    ...(first ? [] : [problem('commander', { id: 'noOathbreaker' })]),
    ...(walkers.length > 2 ? [problem('commander', { id: 'tooManyOathbreakers' })] : []),
    ...(first && second && walkers.length === 2 && !canPair(first, second) ? [cannotPair(first, second)] : []),
    ...(first && spells.length < walkers.length ? [problem('commander', { id: 'noSignatureSpell' })] : []),
    ...(first && spells.length > walkers.length ? [problem('commander', { id: 'tooManySignatureSpells' })] : []),
  ]
}

const cannotPair = (first: DeckCard, second: DeckCard) =>
  problem('commander', { id: 'cannotPair', first: title(first), second: title(second) }, second.card.oracleId)

function canPair(first: DeckCard, second: DeckCard): boolean {
  const abilities = [first, second].map(({ card }) =>
    card.oracleText.split('\n').map((line) => line.replace(/\(.*/, '').trim()),
  )
  const [ofFirst = [], ofSecond = []] = abilities
  const shared = ofFirst.some((line) => /^Partner($|—)/.test(line) && ofSecond.includes(line))
  const named = ofFirst.includes(`Partner with ${second.card.name.split(' // ')[0]}`)
  const joins = (abilities: string[], other: DeckCard) =>
    (abilities.includes('Choose a Background') && isType(other, 'Background')) ||
    (abilities.includes("Doctor's companion") && front(other).endsWith('— Time Lord Doctor'))
  return shared || named || joins(ofFirst, second) || joins(ofSecond, first)
}

const rulebreaker = ({ card }: DeckCard) => card.oracleText.match(/^Rulebreaker —.*/m)?.[0] ?? ''

function checkIdentity(format: Format, commanders: DeckCard[], cards: DeckCard[]): DeckProblem[] {
  const leaders = format === 'oathbreaker' ? commanders.filter((card) => isType(card, 'Planeswalker')) : commanders
  if (!leaders.length) return []
  const allowed = new Set(leaders.flatMap(({ colorIdentity }) => colorIdentity))
  const extraColors = ({ colorIdentity }: DeckCard) => colorIdentity.filter((color) => !allowed.has(color))
  const rules = leaders.map(rulebreaker)
  let outside = cards.filter(
    (card) => extraColors(card).length > 0 && !rules.some((rule) => allowsAnyColor(rule, card)),
  )
  if (rules.some((rule) => /instant and sorcery cards in your deck can include one color/.test(rule))) {
    outside = allowOneMoreColor(outside, extraColors, (card) => isType(card, 'Instant') || isType(card, 'Sorcery'))
  }
  if (format === 'brawl' && !allowed.size) outside = allowOneMoreColor(outside, extraColors, isBasicLand)
  const leader = format === 'oathbreaker' ? 'Oathbreaker' : 'Commander'
  return outside.map((card) =>
    problem(
      'identity',
      { id: 'outsideIdentity', card: title(card), leader, colors: extraColors(card) },
      card.card.oracleId,
    ),
  )
}

function allowsAnyColor(rule: string, card: DeckCard): boolean {
  if (/any basic land cards/.test(rule) && isBasicLand(card)) return true
  if (/any land cards/.test(rule) && isType(card, 'Land')) return true
  const match = rule.match(/can have (.+?) cards(?: with mana value (\d+) or greater)? of any color identity/)
  if (!match) return false
  const [, kinds = '', minManaValue = '0'] = match
  const capitalized = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
  return (
    card.manaValue >= Number(minManaValue) &&
    kinds.split(' and ').some((kind) => kind.split(' ').every((word) => isType(card, capitalized(word))))
  )
}

/** The player may choose one color for some cards, so the one that helps most cards is taken as chosen. */
function allowOneMoreColor(
  outside: DeckCard[],
  extraColors: (card: DeckCard) => Color[],
  applies: (card: DeckCard) => boolean,
): DeckCard[] {
  const single = outside.filter((card) => applies(card) && extraColors(card).length === 1)
  const byColor = Object.values(Object.groupBy(single, (card) => extraColors(card)[0] as Color))
  const chosen = byColor.sort((a, b) => count(b) - count(a))[0] ?? []
  return outside.filter((card) => !chosen.includes(card))
}
