import { expect, it } from 'vitest'
import { formatShare, fullName } from './format.ts'

it.each([
  [0, '0%'],
  [0.02, '<1%'],
  [1, '1%'],
  [33.4, '33%'],
  [99, '99%'],
  [99.98, '>99%'],
  [100, '100%'],
])('shows a share of %d percent as %s', (percent, text) => {
  expect(formatShare(percent)).toBe(text)
})

it('shows the name on the card, and the one in the rules only if the card has another name', () => {
  const farseek = { name: 'Farseek' }
  expect(fullName(farseek)).toBe('Farseek')
  expect(fullName({ ...farseek, localName: 'Weitsicht' })).toBe('Weitsicht')
  const adventure = { ...farseek, flavorName: 'Newfound Adventure' }
  expect(fullName(adventure)).toBe('Newfound Adventure (Farseek)')
  expect(fullName({ ...adventure, localName: 'Neues Abenteuer' })).toBe('Neues Abenteuer (Farseek)')
})
