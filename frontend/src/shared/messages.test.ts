import { expect, it } from 'vitest'
import { type Message, textIn } from './messages.ts'

it('puts the values into the text of each language', () => {
  const message: Message = { id: 'outsideIdentity', card: 'Charm', leader: 'Commander', colors: ['U', 'B'] }
  expect(textIn('en', message)).toBe('“Charm” does not fit the color identity of the Commander: Blue, Black.')
  expect(textIn('de', message)).toBe('„Charm“ passt nicht zur Farbidentität des Commanders: Blau, Schwarz.')
  expect(textIn('de', { id: 'deckGone' })).toBe('Dieses Deck gibt es nicht mehr.')
})

it('survives a message from a newer server', () => {
  expect(textIn('en', { id: 'notInventedYet' } as unknown as Message)).toBe('notInventedYet')
})
