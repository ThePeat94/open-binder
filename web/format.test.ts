import { expect, it } from 'vitest'
import { formatShare } from './format.ts'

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
