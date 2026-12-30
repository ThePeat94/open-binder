import { queryOptions } from '@tanstack/react-query'
import { showUndoWithRetry } from '../components/undo.tsx'
import { t } from '../messages.ts'
import type {
  Collection,
  CollectionInput,
  CollectionPatch,
  DatedCopy,
  DeletedCollection,
} from '../shared/collections.ts'
import { LONG_LIMIT, request, send, toParams, useChange } from './request.ts'

export const collectionsQuery = queryOptions({
  queryKey: ['collections'],
  queryFn: () => request<Collection[]>('/api/collections'),
})

export const useCreateCollection = (onCreated: (collection: Collection) => void) =>
  useChange((input: CollectionInput) => send<Collection>('POST', '/api/collections', input), onCreated)

export const useUpdateCollection = (id: number, onDone?: () => void) =>
  useChange((patch: CollectionPatch) => send('PATCH', `/api/collections/${id}`, patch), onDone)

export function useDeleteCollection(collection: Collection, onDeleted: () => void, onRestored: () => void) {
  const restore = useChange(
    (deleted: DeletedCollection) => send('POST', '/api/collections/restore', deleted, LONG_LIMIT),
    onRestored,
  )
  return useChange(
    (keepCards: boolean) => {
      const url = `/api/collections/${collection.id}?${toParams({ keepCards })}`
      return send<DatedCopy[]>('DELETE', url, undefined, LONG_LIMIT)
    },
    (copies, keepCards) => {
      onDeleted()
      showUndoWithRetry(t.collectionDeleted(collection.name), () =>
        restore.mutateAsync({ collection, copies, keepCards }),
      )
    },
  )
}
