import { notifications } from '@mantine/notifications'
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { setConnected } from '../connection.ts'
import { textOf } from '../i18n.ts'
import { isHosted } from '../isHosted.ts'
import { t } from '../messages.ts'
import type { Message } from '../shared/messages.ts'

/** In milliseconds. Whoever has no answer by then gets none any more. */
const USUAL_LIMIT = 10_000
/** For whole collections, which are large for a slow connection, and for everything that waits for Scryfall. */
export const LONG_LIMIT = 60_000
/** For sending files. */
export const FILE_LIMIT = 300_000

/** The server has said why it did not do something. */
export class Refusal extends Error {
  readonly id: Message['id']

  constructor(message: Message) {
    super(textOf(message))
    this.id = message.id
  }
}

type Options = Omit<RequestInit, 'signal'> & { signal?: AbortSignal; limit?: number }

export async function request<T>(url: string, { signal, limit = USUAL_LIMIT, ...init }: Options = {}): Promise<T> {
  signal?.throwIfAborted()
  const ending = new AbortController()
  signal?.addEventListener('abort', () => ending.abort(signal.reason))
  const timer = setTimeout(() => ending.abort(new DOMException('', 'TimeoutError')), limit)
  try {
    const response = await fetch(url, { ...init, signal: ending.signal })
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: Message } | null
      if (body?.error?.id === 'notConnected') setConnected(false)
      throw body?.error?.id ? new Refusal(body.error) : new Error(t.serverStatus(response.status))
    }
    return (response.status === 204 ? undefined : await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

const UNREACHABLE = isHosted ? t.serverUnreachable : t.computerUnreachable

/**
 * Nobody knows then if the request has arrived. An answer that is no JSON comes from something in between, such as the
 * login page of a public Wi-Fi.
 */
export const isUnanswered = (error: Error) =>
  error instanceof TypeError || error instanceof SyntaxError || error.name === 'TimeoutError'

export const describeError = (error: Error) => (isUnanswered(error) ? UNREACHABLE : error.message)
export const showError = (error: Error) => void notifications.show({ color: 'red', message: describeError(error) })

export function send<T>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  body?: unknown,
  limit?: number,
): Promise<T> {
  const options = { method, ...(limit && { limit }) }
  if (body === undefined) return request<T>(url, options)
  return request<T>(url, { ...options, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

export const toParams = (values: Record<string, string | number | boolean | undefined>) =>
  new URLSearchParams(
    Object.entries(values)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  )

export const PAGE_SIZE = 60

export function nextOffset(offset: number, received: number, total: number): number | undefined {
  return received > 0 && offset + received < total ? offset + received : undefined
}

const MAYBE_SAVED_VISIBLE_MS = 12_000

/** What no change of the user affects. */
const FIXED: unknown[] = ['import', 'artworks', 'local names']
export const isUserData = ([area]: QueryKey) => !FIXED.includes(area)

/** Most changes affect counts and values in many places, so all data is reloaded afterwards. */
export function useChange<Input, Result>(
  mutationFn: (input: Input) => Promise<Result>,
  onSuccess?: (result: Result, input: Input) => void,
  isAffected: (key: QueryKey) => boolean = isUserData,
) {
  const client = useQueryClient()
  const loadAgain = () => client.invalidateQueries({ predicate: ({ queryKey }) => isAffected(queryKey) })
  return useMutation({
    mutationFn,
    onSuccess: (result, input) => {
      void loadAgain()
      onSuccess?.(result, input)
    },
    onError(error) {
      if (!isUnanswered(error)) return showError(error)
      const message = `${describeError(error)} ${t.maybeSaved}`
      notifications.show({ color: 'red', message, autoClose: MAYBE_SAVED_VISIBLE_MS })
      // Loading everything from a server that is gone would only replace the page with an error.
      void request('/api/version').then(loadAgain, () => {})
    },
  })
}
