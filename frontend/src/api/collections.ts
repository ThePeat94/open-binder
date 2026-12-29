import { queryOptions } from '@tanstack/react-query'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
import { t } from '../messages.ts'
import type {
  Collection,
  CollectionInput,
  CollectionPatch,
  DatedCopy,
  DeletedCollection,
} from '../shared/collections.ts'
import { request, send, toParams, useChange } from './request.ts'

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
    (deleted: DeletedCollection) => send('POST', '/api/collections/restore', deleted),
    onRestored,
  )
  return useChange(
    (keepCards: boolean) => send<DatedCopy[]>('DELETE', `/api/collections/${collection.id}?${toParams({ keepCards })}`),
    (copies, keepCards) => {
      onDeleted()
      const bringBack = () => void restore.mutateAsync({ collection, copies, keepCards }).catch(offerUndo)
      const offerUndo = () => showUndo(t.collectionDeleted(collection.name), bringBack, LONG_VISIBLE_MS)
      offerUndo()
    },
  )
}
