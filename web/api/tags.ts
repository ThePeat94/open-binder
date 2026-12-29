import { queryOptions } from '@tanstack/react-query'
import type { SharedTag, TagChange } from '../../shared/collections.ts'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
import { t } from '../messages.ts'
import { send, useChange } from './request.ts'

const urlOf = (name: string) => `/api/tags/${encodeURIComponent(name)}`

export const sharedTagsQuery = (cardIds: string[]) =>
  queryOptions({
    queryKey: ['tags', 'shared', cardIds],
    queryFn: () => send<SharedTag[]>('POST', '/api/tags/shared', { cardIds }),
  })

const changeTags = (changes: TagChange[]) => send<TagChange[]>('POST', '/api/tags/change', { changes })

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
