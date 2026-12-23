import { expect, it } from 'vitest'
import { createTracker } from './tracker.ts'

/** One letter per camera image, 100 ms apart. A dot is an image without a sure result. */
function play(images: string): string {
  const tracker = createTracker()
  return [...images].filter((card, index) => tracker.see(card === '.' ? null : card, index * 100)).join('')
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

it('does not count a card again because one image was blurred after a long pause', () => {
  const tracker = createTracker()
  tracker.see('a', 0)
  tracker.see('a', 100)
  tracker.see(null, 2000)
  tracker.see('a', 2100)
  expect(tracker.see('a', 2200)).toBe(false)
})

it('starts over after a reset', () => {
  const tracker = createTracker()
  tracker.see('a', 0)
  expect(tracker.see('a', 100)).toBe(true)
  tracker.reset()
  tracker.see('a', 200)
  expect(tracker.see('a', 300)).toBe(true)
})
