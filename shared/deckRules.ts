import { COLOR_LABEL, type Color, FORMAT_LABEL, type Format } from './api.ts'
import type { DeckCard, DeckProblem } from './decks.ts'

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

/** Checks everything except the conditions of companions. Cards under "maybe" do not count. */
export function checkDeck(format: Format | null, list: DeckCard[]): DeckProblem[] {
  const problems = format ? findProblems(format, list) : []
  return [...new Map(problems.map((problem) => [problem.message, problem])).values()]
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
        problem('commander', `${title(card)} kann in ${FORMAT_LABEL[format]} kein Commander sein.`, card.card.oracleId),
      ),
      ...checkCopies(cards, 4),
      ...cards.flatMap((card) => checkLegality(format, card)),
    ]
  }
  const noMaximum = commanders.some((commander) => /no maximum deck size/.test(rulebreaker(commander)))
  return [
    ...(format === 'oathbreaker' ? checkOathbreakers(commanders) : checkCommanders(format, commanders)),
    ...(size < exactSize ? [tooFew(exactSize - size)] : []),
    ...(size > exactSize && !noMaximum ? [tooMany(size - exactSize)] : []),
    ...checkCompanion(side),
    ...checkCopies(cards, 1),
    ...cards
      .filter(({ section }) => format !== 'paupercommander' || section !== 'commander')
      .flatMap((card) => checkLegality(format, card)),
    ...checkIdentity(format, commanders, cards),
  ]
}

const problem = (kind: DeckProblem['kind'], message: string, oracleId: string | null = null): DeckProblem => ({
  kind,
  message,
  oracleId,
})
const count = (cards: DeckCard[]) => cards.reduce((sum, { quantity }) => sum + quantity, 0)
const title = ({ card }: DeckCard) => `„${card.name.split(' // ')[0]}“`
const front = (card: DeckCard) => card.card.typeLine.split(' // ')[0] ?? ''
const isType = (card: DeckCard, type: string) => front(card).split(' ').includes(type)
const isBasicLand = (card: DeckCard) => isType(card, 'Basic') && isType(card, 'Land')

const tooFew = (missing: number) =>
  problem('size', missing === 1 ? 'Das Deck braucht noch 1 Karte.' : `Das Deck braucht noch ${missing} Karten.`)
const tooMany = (extra: number) =>
  problem('size', extra === 1 ? 'Das Deck hat 1 Karte zu viel.' : `Das Deck hat ${extra} Karten zu viel.`)

function checkSideboard(side: DeckCard[]): DeckProblem[] {
  const size = count(side)
  if (size <= MAX_SIDEBOARD) return []
  return [problem('sideboard', `Das Sideboard hat ${size} Karten, erlaubt sind ${MAX_SIDEBOARD}.`)]
}

function checkCompanion(side: DeckCard[]): DeckProblem[] {
  const isCompanion = side.length === 1 && count(side) === 1 && /^Companion —/m.test(side[0]?.card.oracleText ?? '')
  if (!side.length || isCompanion) return []
  return [problem('sideboard', 'Im Sideboard darf hier nur ein einzelner Gefährte (Companion) liegen.')]
}

function checkCopies(cards: DeckCard[], usualLimit: number): DeckProblem[] {
  const byCard = Map.groupBy(cards, ({ card }) => card.oracleId)
  return [...byCard].flatMap(([oracleId, copies]) => {
    const [first] = copies
    if (!first) return []
    const restricted = copies.some(({ legality }) => legality === 'restricted')
    const limit = restricted ? 1 : (ownLimit(first) ?? usualLimit)
    const quantity = count(copies)
    if (quantity <= limit) return []
    const allowed = limit === 1 ? 'erlaubt ist 1' : `erlaubt sind ${limit}`
    const why = restricted ? ' (beschränkt)' : ''
    return [problem('copies', `${title(first)} ist ${quantity}-mal im Deck, ${allowed}${why}.`, oracleId)]
  })
}

function ownLimit(card: DeckCard): number | null {
  if (isBasicLand(card)) return Number.POSITIVE_INFINITY
  const amount = card.card.oracleText.match(/deck can have (any number of|up to (\w+)) cards named/)
  if (!amount) return null
  return amount[2] ? NUMBER_WORDS.indexOf(amount[2]) : Number.POSITIVE_INFINITY
}

function checkLegality(format: Format, card: DeckCard): DeckProblem[] {
  const { legality, legalInOtherPrinting } = card
  if (legality === 'legal' || legality === 'restricted') return []
  const status =
    legality === 'banned' ? 'verboten' : legalInOtherPrinting ? 'nur in anderen Auflagen erlaubt' : 'nicht erlaubt'
  return [problem('legality', `${title(card)} ist in ${FORMAT_LABEL[format]} ${status}.`, card.card.oracleId)]
}

function checkCommanders(format: Format, commanders: DeckCard[]): DeckProblem[] {
  if (!commanders.length) return [problem('commander', 'Es fehlt ein Commander.')]
  if (commanders.length > 2) return [problem('commander', 'Es sind höchstens zwei Commander erlaubt.')]
  const [first, second] = commanders
  if (first && second && !canPair(first, second)) return [cannotPair(first, second)]
  return commanders
    .filter((card) => !canLead(format, card) && !(second && isType(card, 'Background')))
    .map((card) => problem('commander', `${title(card)} kann kein Commander sein.`, card.card.oracleId))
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
    ...others.map((card) =>
      problem('commander', `${title(card)} kann weder Oathbreaker noch Signature Spell sein.`, card.card.oracleId),
    ),
    ...(first ? [] : [problem('commander', 'Es fehlt ein Planeswalker als Oathbreaker.')]),
    ...(walkers.length > 2 ? [problem('commander', 'Es sind höchstens zwei Oathbreaker erlaubt.')] : []),
    ...(first && second && walkers.length === 2 && !canPair(first, second) ? [cannotPair(first, second)] : []),
    ...(first && spells.length < walkers.length
      ? [problem('commander', 'Es fehlt ein Spontanzauber oder eine Hexerei als Signature Spell.')]
      : []),
    ...(first && spells.length > walkers.length
      ? [problem('commander', 'Jeder Oathbreaker hat nur einen Signature Spell.')]
      : []),
  ]
}

const cannotPair = (first: DeckCard, second: DeckCard) =>
  problem(
    'commander',
    `${title(first)} und ${title(second)} dürfen nicht zusammen Commander sein.`,
    second.card.oracleId,
  )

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
  return outside.map((card) => {
    const colors = extraColors(card).map((color) => COLOR_LABEL[color])
    const message = `${title(card)} passt nicht zur Farbidentität des ${leader}s: ${colors.join(', ')}.`
    return problem('identity', message, card.card.oracleId)
  })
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
