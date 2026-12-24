import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { ListInput, ListPreview, ListResult } from '../../shared/listImport.ts'
import { showUndo } from '../components/undo.tsx'
import { formatCards } from '../format.ts'
import { t } from '../messages.ts'
import { send, useChange } from './request.ts'

/** Long enough to look at the new collections first. */
const VISIBLE_MS = 30_000

/** The `id` stands for the text in the cache, because a file can be large. */
export type CardList = { id: number; text: string }

export const listPreviewQuery = ({ id, text }: CardList, choice: Pick<ListInput, 'to' | 'folders'>) =>
  queryOptions({
    queryKey: ['import', 'list', id, choice],
    queryFn: () => send<ListPreview>('POST', '/api/entries/import/preview', { text, ...choice, onlyMissing: true }),
    placeholderData: keepPreviousData,
    retry: false,
  })

export function useImportList(onImported: () => void) {
  const undo = useChange((result: ListResult) => send('POST', '/api/entries/import/undo', result))
  return useChange(
    (input: ListInput) => send<ListResult>('POST', '/api/entries/import', input),
    (result) => {
      onImported()
      const cards = result.copies.reduce((sum, { quantity }) => sum + quantity, 0)
      showUndo(t.imported(formatCards(cards)), () => undo.mutate(result), VISIBLE_MS)
    },
  )
}
