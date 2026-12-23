import { notifications } from '@mantine/notifications'
import {
  type Collection,
  type CsvImportResult,
  type Entry,
  type EntryPatch,
  type NewEntry,
  UNSORTED,
} from '../../shared/collections.ts'
import { request, send, useChange } from './request.ts'

export const useAddEntry = (cardName: string) =>
  useChange(
    (entry: NewEntry) => send<Entry>('POST', '/api/entries', entry),
    ({ id, collectionId, collectionName, quantity }) => {
      const place = collectionId === UNSORTED ? 'deiner Sammlung' : `„${collectionName}“`
      notifications.show({ id: `added-${id}`, message: `${cardName} liegt jetzt ${quantity}× in ${place}.` })
    },
  )

export const useUpdateEntry = () =>
  useChange(({ id, ...patch }: EntryPatch & { id: number }) => send<Entry | null>('PATCH', `/api/entries/${id}`, patch))

export const useCreateCollection = (onCreated: (collection: Collection) => void) =>
  useChange((name: string) => send<Collection>('POST', '/api/collections', { name }), onCreated)

export const useRenameCollection = (onDone: () => void) =>
  useChange(({ id, name }: { id: number; name: string }) => send('PATCH', `/api/collections/${id}`, { name }), onDone)

export const useDeleteCollection = (onDone: () => void) =>
  useChange((id: number) => send('DELETE', `/api/collections/${id}`), onDone)

export const useSetTags = (oracleId: string) =>
  useChange((tags: string[]) => send<string[]>('PUT', `/api/tags/${encodeURIComponent(oracleId)}`, { tags }))

export const useImportCsv = (collectionId: number) =>
  useChange(async (file: File) =>
    request<CsvImportResult>(`/api/collections/${collectionId}/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: await file.text(),
    }),
  )
