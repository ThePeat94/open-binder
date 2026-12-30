import { queryOptions } from '@tanstack/react-query'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
import { t } from '../messages.ts'
import type { SharedTag, Tag, TagChange } from '../shared/collections.ts'
import { LONG_LIMIT, request, send, useChange } from './request.ts'

const urlOf = (name: string) => `/api/tags/${encodeURIComponent(name)}`

export const tagsQuery = queryOptions({ queryKey: ['tags'], queryFn: () => request<Tag[]>('/api/tags') })

export const sharedTagsQuery = (cardIds: string[]) =>
  queryOptions({
    queryKey: ['tags', 'shared', cardIds],
    queryFn: () => send<SharedTag[]>('POST', '/api/tags/shared', { cardIds }, LONG_LIMIT),
  })

export const useSetTags = (oracleId: string) =>
  useChange((tags: string[]) => send<string[]>('PUT', `/api/tags/${encodeURIComponent(oracleId)}`, { tags }))

const changeTags = (changes: TagChange[]) => send<TagChange[]>('POST', '/api/tags/change', { changes }, LONG_LIMIT)

export function useChangeTags(cards: string, onDone: () => void) {
  const undo = useChange(changeTags)
  return useChange(changeTags, (done) => {
    onDone()
    const back = done.map((change) => ({ ...change, isSet: !change.isSet }))
    showUndo(t.tagsChanged(cards), () => undo.mutate(back), LONG_VISIBLE_MS)
  })
}

export const useRenameTag = (name: string, onDone: () => void) =>
  useChange((newName: string) => send('PATCH', urlOf(name), { name: newName }), onDone)

export const useDeleteTag = (name: string, onDone: () => void) => useChange(() => send('DELETE', urlOf(name)), onDone)
