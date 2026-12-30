import { expect, it } from 'vitest'
import { parseQuery } from '../../shared/query.ts'
import { describeFilter } from './describeFilter.ts'

const release = { code: 'blb', name: 'Bloomburrow', releasedAt: '2024-08-02' }
const SETS = [{ ...release, release, cards: 300, owned: 2, cover: null }]

it.each([
  ['t:creature,land', 'Creatures or Lands'],
  ['t:goblin', 'Type goblin'],
  ['-t:creature', 'Without Creatures'],
  ['o:"draw a card"', 'Text “draw a card”'],
  ['c:rg', 'Color', 'RG'],
  ['c=izzet', 'Exactly', 'UR'],
  ['c<=r', 'Color ≤', 'R'],
  ['c:c', 'Color', 'C'],
  ['id:ub', 'Commander', 'UB'],
  ['mv<=2', 'Mana value ≤ 2'],
  ['mv:3', 'Mana value = 3'],
  ['r:r,mythic', 'Rare or Mythic'],
  ['s=BLB', 'Bloomburrow'],
  ['s:alara', 'Set alara'],
  ['-s=blb,ltr', 'Without Bloomburrow or Set ltr'],
  ['f:edh', 'Legal in Commander'],
  ['is:owned', 'Owned'],
  ['-is:owned', 'Missing'],
  ['owned>=4', 'Owned ≥ 4'],
  ['tag:trade', 'Tag trade'],
  ['in="Red binder"', 'In “Red binder”'],
  ['-in="Red binder"', 'Not in “Red binder”'],
  ['-bolt', 'Without bolt'],
  ['include:extras', 'Tokens and extras'],
  ['mv!=2', 'Mana value ≠ 2'],
  ['mv:even', 'Mana value even'],
  ['mv!=odd', 'Mana value ≠ odd'],
  ['pow>=4', 'Power ≥ 4'],
  ['pow>tou', 'Power > Toughness'],
  ['-pt:7', 'Without Power + toughness = 7'],
  ['fo:"end of turn"', 'Full text “end of turn”'],
  ['-!fire', 'Without “fire”'],
  ['t:goblin or t:elf c:r', 'Type goblin or (Type elf and Color Red)'],
  ['(t:goblin or bolt) ', 'Type goblin or bolt'],
  ['(t:goblin or bolt c:pink or c:pink)', 'Type goblin or bolt'],
  ['(a (r:c,u or b) or c)', '(a and (Common or Uncommon or b)) or c'],
  ['-(t:elf or t:goblin)', 'Without Type elf or Type goblin'],
  ['-(t:elf -is:owned)', 'Without (Type elf and Missing)'],
])('describes %j', (query, text, mana = '') => {
  const [term] = parseQuery(query)
  const label = term && describeFilter(term, SETS)
  expect([label?.text, label?.mana.join('')]).toEqual([text, mana])
})
