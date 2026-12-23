import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new Error(body?.message ?? `Der Server antwortet mit Status ${response.status}.`)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export function send<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<T> {
  if (body === undefined) return request<T>(url, { method })
  return request<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

/** Everything the user can change affects counts and values in many places, so all data is reloaded afterwards. */
export function useChange<Input, Result>(
  mutationFn: (input: Input) => Promise<Result>,
  onSuccess?: (result: Result, input: Input) => void,
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (result, input) => {
      void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'import' })
      onSuccess?.(result, input)
    },
    onError: (error) => notifications.show({ color: 'red', message: error.message }),
  })
}
