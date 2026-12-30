import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { describeError, isUnanswered, request } from './request.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Answers when the promise does, and ends early like the one of the browser. */
const stubFetch = (answer: Promise<Response>) =>
  vi.stubGlobal('fetch', (_url: string, { signal }: { signal: AbortSignal }) => {
    const ended = new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    return Promise.race([answer, ended])
  })
const errorOf = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (error: Error) => error,
  )

it('gives up when there is no answer in time', async () => {
  stubFetch(new Promise(() => {}))
  const [usual, long] = [vi.fn(), vi.fn()]
  void errorOf(request('/api/sets')).then(usual)
  void errorOf(request('/api/entries/copies', { limit: 60_000 })).then(long)
  await vi.advanceTimersByTimeAsync(9_900)
  expect(usual).not.toBeCalled()
  await vi.advanceTimersByTimeAsync(200)
  const [error] = usual.mock.lastCall as [Error]
  expect(isUnanswered(error)).toBe(true)
  expect(describeError(error)).toMatch(/^The server does not answer/)
  await vi.advanceTimersByTimeAsync(49_000)
  expect(long).not.toBeCalled()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(long).toBeCalled()
})

it('ends when nobody wants the answer any more', async () => {
  stubFetch(new Promise(() => {}))
  const unwanted = new AbortController()
  const running = errorOf(request('/api/sets', { signal: unwanted.signal }))
  unwanted.abort()
  expect(await running).toMatchObject({ name: 'AbortError' })
  expect(await errorOf(request('/api/sets', { signal: unwanted.signal }))).toMatchObject({ name: 'AbortError' })
})

it('tells an answer of the server from one of something in between', async () => {
  stubFetch(Promise.resolve(Response.json({ error: { id: 'collectionGone' } }, { status: 404 })))
  const refused = (await errorOf(request('/api/sets'))) as Error
  expect([isUnanswered(refused), refused.message]).toEqual([false, 'This collection no longer exists.'])
  stubFetch(Promise.resolve(new Response('<!doctype html><title>Welcome to our Wi-Fi</title>')))
  expect(isUnanswered((await errorOf(request('/api/sets'))) as Error)).toBe(true)
})
