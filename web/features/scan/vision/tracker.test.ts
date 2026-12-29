import { describe, expect, it } from 'vitest'
import { rectangle } from '../../../../shared/scan/geometry.ts'
import { createTracker } from './tracker.ts'

const lying = (card: string, place = 1, shift = 0) => ({
  card,
  corners: rectangle(place * 200 + shift, 100, 126, 176),
  hash: card,
})

/** One letter per camera image, 100 ms apart. A dot is an image without a sure result. */
function play(images: string): string {
  const tracker = createTracker()
  return [...images]
    .flatMap((card, index) => tracker.see({ seen: card === '.' ? [] : [lying(card)] }, index * 100))
    .map(({ card }) => card)
    .join('')
}

it.each([
  ['a card is reported once while it stays', 'aaaaaaaaaa', 'a'],
  ['a single result is not enough', '..a..b..a.', ''],
  ['two different results in a row are not enough', 'abab', ''],
  ['a short interruption does not count the card again', 'aaa...aaa', 'a'],
  ['the same card counts again after it was taken away', 'aaa.........aaa', 'aa'],
  ['the next card is reported right away', 'aaabbb', 'ab'],
  ['going back to the card before counts again', 'aaabbbaaa', 'aba'],
])('%s', (_label, images, reported) => {
  expect(play(images)).toBe(reported)
})

it('counts a card from a single image when it is clear enough, and still only once', () => {
  const tracker = createTracker()
  const clear = { ...lying('a'), isClear: true }
  expect(tracker.see({ seen: [clear] }, 0)).toHaveLength(1)
  expect(tracker.see({ seen: [clear] }, 100)).toEqual([])
  expect(tracker.see({ seen: [{ ...lying('a', 2), isClear: true }] }, 200)).toEqual([])
})

it('does not count a card again because one image was blurred after a long pause', () => {
  const tracker = createTracker()
  tracker.see({ seen: [lying('a')] }, 0)
  tracker.see({ seen: [lying('a')] }, 100)
  tracker.see({ seen: [] }, 2000)
  tracker.see({ seen: [lying('a')] }, 2100)
  expect(tracker.see({ seen: [lying('a')] }, 2200)).toEqual([])
})

describe('several cards', () => {
  /** Every entry is one camera image: cards with the number of their place, as in "a1 b2". */
  function playPlaces(images: string[], milliseconds = 200): string {
    const tracker = createTracker()
    return images
      .flatMap((image, index) => {
        const seen = image.split(' ').filter(Boolean)
        return tracker.see(
          { seen: seen.map(([card, place]) => lying(card as string, Number(place), index % 3)) },
          index * milliseconds,
        )
      })
      .map(({ card }) => card)
      .join('')
  }
  const again = (count: number, ...images: string[]) => Array.from({ length: count }, () => images).flat()

  it('count once each, no matter how often the search switches between them', () => {
    expect(playPlaces(['a1', 'a1 b2', 'b2', ...again(100, 'a1', '', 'b2')])).toBe('ab')
    expect(playPlaces(['a1', 'a1 b2', 'b2', ...again(20, ...again(8, 'b2', ''), 'a1')])).toBe('ab')
  })

  it('count once each when they are found in the same image', () => {
    expect(playPlaces(again(20, 'a1 b2 c3'))).toBe('abc')
  })

  it('do not count again on the pile beside, which grows with every card', () => {
    const cards = [...'abcdef']
    const images = cards.flatMap((card, index) => [...again(5, `${card}1 ${cards[index - 1] ?? ''}2`), `${card}2`, ''])
    expect(playPlaces(images.map((image) => image.replace(' 2', '')))).toBe('abcdef')
  })

  it('count for every copy that lies there at the same time', () => {
    expect(playPlaces([...again(3, 'a1'), ...again(20, 'a1 a2')])).toBe('aa')
  })

  it('count again as the next copy while the one before lies on the pile', () => {
    expect(playPlaces([...again(4, 'a1'), ...again(3, 'a2'), ...again(6, 'a1 a2')])).toBe('aa')
  })
})

describe('a card in its place', () => {
  const counted = () => {
    const tracker = createTracker()
    for (const time of [0, 100]) tracker.see({ seen: [lying('a')] }, time)
    return tracker
  }

  it('need not be recognised again', () => {
    const tracker = counted()
    for (let time = 200; time < 20_000; time += 200) tracker.see({ seen: [], still: ['a'] }, time)
    expect(tracker.cards).toHaveLength(1)
    expect(tracker.see({ seen: [lying('a')] }, 20_000)).toEqual([])
  })

  it('may be hidden behind a hand for some seconds, but then has to lie exactly as before', () => {
    const tracker = counted()
    const [before] = tracker.known(200)
    for (let time = 200; time < 3000; time += 200) tracker.see({ seen: [], still: [null] }, time)
    const [after] = tracker.known(3000)
    expect(after?.maxChange).toBeLessThan(before?.maxChange as number)
    tracker.see({ seen: [], still: ['a'] }, 3000)
    expect(tracker.known(3200)).toEqual([before])
  })

  it.each([
    [5, 0],
    [6, 1],
  ])('after %i searches in vain, the card in another place counts as %i more', (searches, added) => {
    const tracker = counted()
    for (let search = 1; search <= searches; search++) tracker.see({ seen: [] }, search * 2000)
    tracker.see({ seen: [lying('a', 2)] }, 13_000)
    expect(tracker.see({ seen: [lying('a', 2)] }, 13_100)).toHaveLength(added)
  })

  it('is kept by an unclear image, which never counts a card', () => {
    const tracker = counted()
    for (let time = 200; time < 4000; time += 200) {
      expect(tracker.see({ seen: [], unclear: [lying('a'), lying('b', 2)] }, time)).toEqual([])
    }
    expect(tracker.cards).toMatchObject([{ card: 'a', lastSeen: 3800 }])
  })

  it('does not get old while the camera image stays the same', () => {
    const tracker = counted()
    tracker.stay(9000)
    tracker.see({ seen: [] }, 9100)
    expect(tracker.cards).toHaveLength(1)
  })
})
