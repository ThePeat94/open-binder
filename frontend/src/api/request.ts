import { notifications } from '@mantine/notifications'
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { setConnected } from '../connection.ts'
import { textOf } from '../i18n.ts'
import { isHosted } from '../isHosted.ts'
import { t } from '../messages.ts'
import type { Message } from '../shared/messages.ts'

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: Message } | null
    if (body?.error?.id === 'notConnected') setConnected(false)
    throw new Error(body?.error?.id ? textOf(body.error) : t.serverStatus(response.status))
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

const UNREACHABLE = isHosted ? t.serverUnreachable : t.computerUnreachable

export const describeError = (error: Error) => (error instanceof TypeError ? UNREACHABLE : error.message)
export const showError = (error: Error) => void notifications.show({ color: 'red', message: describeError(error) })

export function send<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<T> {
  if (body === undefined) return request<T>(url, { method })
  return request<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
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
  return useMutation({
    mutationFn,
    onSuccess: (result, input) => {
      void client.invalidateQueries({ predicate: ({ queryKey }) => isAffected(queryKey) })
      onSuccess?.(result, input)
    },
    onError: showError,
  })
}
