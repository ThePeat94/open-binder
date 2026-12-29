import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** Like after a reload, when only the stored list is left. */
async function startAgain() {
  vi.resetModules()
  const { newId } = await import('./newId.ts')
  return (count: number) => Array.from({ length: count }, newId)
}

it('gives every card its own number, also in the same millisecond and after a reload', async () => {
  vi.setSystemTime('2026-12-29T20:00:00Z')
  const before = (await startAgain())(3)
  vi.setSystemTime('2026-12-29T20:00:01Z')
  const all = [...before, ...(await startAgain())(3)]
  expect(all).toEqual([...new Set(all)].toSorted())
})
