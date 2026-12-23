import { describe, expect, it } from 'vitest'
import { type ScryfallCard, toCardRow } from './scryfall.ts'
import { scryfallCard } from './testing/cards.ts'

const row = (overrides: Partial<ScryfallCard>) => toCardRow(scryfallCard(overrides))

describe('toCardRow', () => {
  it.each<[Partial<ScryfallCard>, string]>([
    [{ frame: '1993' }, 'old'],
    [{ frame: '1997', set: 'dmr' }, 'old'],
    [{ frame: '2003' }, 'modern'],
    [{ frame: '2015', frame_effects: ['legendary'] }, 'modern'],
    [{ frame: '2015', border_color: 'borderless', full_art: true }, 'modern borderless fullart'],
    [{ frame: '2015', frame_effects: ['extendedart'] }, 'modern extended'],
    [{ frame: 'future' }, 'future'],
  ])('%j looks %s', (overrides, look) => {
    expect(row(overrides)?.look).toBe(look)
  })

  it('takes illustration and small image from the front', () => {
    const face = (side: string) => ({
      illustration_id: side,
      image_uris: { thumb: `https://cards.scryfall.io/${side}` },
    })
    expect(row({ image_uris: undefined, card_faces: [face('front'), face('back')] })).toMatchObject({
      illustration_id: 'front',
      image_thumb: 'https://cards.scryfall.io/front',
    })
    expect(row({ image_uris: { small: 'https://cards.scryfall.io/small' } })).toMatchObject({
      image_thumb: 'https://cards.scryfall.io/small',
    })
  })

  it('knows no small image while Scryfall only has a placeholder', () => {
    const image_uris = { thumb: 'https://cards.scryfall.io/thumb' }
    expect(row({ image_uris, image_status: 'placeholder' })?.image_thumb).toBeNull()
    expect(row({ image_uris, image_status: 'lowres' })?.image_thumb).toBe(image_uris.thumb)
  })

  it('uses the card itself when the illustration is unknown', () => {
    expect(row({ id: 'card' })?.illustration_id).toBe('card')
  })
})
