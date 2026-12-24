import { notifications } from '@mantine/notifications'
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import type { Message } from '../../shared/messages.ts'
import { textOf } from '../i18n.ts'
import { isHosted } from '../isHosted.ts'

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: Message } | null
    throw new Error(body?.error?.id ? textOf(body.error) : `Der Server antwortet mit Status ${response.status}.`)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

const UNREACHABLE = isHosted
  ? 'Der Server antwortet nicht. Prüfe deine Internetverbindung.'
  : 'Der Server antwortet nicht. Läuft die App noch im Terminal?'

export const describeError = (error: Error) => (error instanceof TypeError ? UNREACHABLE : error.message)

export function send<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<T> {
  if (body === undefined) return request<T>(url, { method })
  return request<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

/** Work on the server that no change of the user affects. */
const JOBS: unknown[] = ['import', 'artworks']
const isUserData = ([area]: QueryKey) => !JOBS.includes(area)

/** Most changes affect counts and values in many places, so all data is reloaded afterwards. */
export function useChange<Input, Result>(
  mutationFn: (input: Input) => Promise<Result>,
  onSuccess?: (result: Result, input: Input) => void,
  isAffected: (key: QueryKey) => boolean = isUserData,
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (result, input) => {
      void client.invalidateQueries({ predicate: ({ queryKey }) => isAffected(queryKey) })
      onSuccess?.(result, input)
    },
    onError: (error) => notifications.show({ color: 'red', message: describeError(error) }),
  })
}
