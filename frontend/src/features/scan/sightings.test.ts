import { expect, it } from 'vitest'
import { rectangle } from '../../shared/scan/geometry.ts'
import { recognize } from './sightings.ts'
import { candidate, sure } from './testing/candidates.ts'

it('takes the closest result when two places overlap like no two cards can', async () => {
  const whole = { corners: rectangle(0, 0, 126, 176), hash: 'whole', score: 1 }
  const part = { corners: rectangle(30, 20, 126, 176), hash: 'part', score: 1 }
  const inside = { corners: rectangle(20, 0, 63, 88), hash: 'inside', score: 1 }
  const below = { corners: rectangle(0, 95, 126, 176), hash: 'below', score: 1 }
  const match = async ([hash]: string[]) => sure({ ...candidate(hash as string), distance: hash === 'whole' ? 9 : 40 })
  const cards = await recognize([[part], [whole], [inside], [below]], match)
  expect(cards.map(({ card }) => card)).toEqual(['whole', 'below'])
})

it('is only sure about something with the edges of a card, or with nearly the same picture', async () => {
  const confidences = [
    [1, 40],
    [0.7, 40],
    [0.7, 20],
  ].map(async ([score, distance]) => {
    const view = { corners: rectangle(0, 0, 126, 176), hash: '', score: score as number }
    const [found] = await recognize([[view]], async () => sure({ ...candidate('Bolt'), distance: distance as number }))
    return found?.confidence
  })
  expect(await Promise.all(confidences)).toEqual(['sure', 'unsure', 'sure'])
})
