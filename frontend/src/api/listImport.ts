import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
import { formatCards } from '../format.ts'
import { t } from '../messages.ts'
import type { ListInput, ListPreview, ListResult } from '../shared/listImport.ts'
import { countCards } from './entries.ts'
import { FILE_LIMIT, send, useChange } from './request.ts'

/** The `id` stands for the text in the cache, because a file can be large. */
export type CardList = { id: number; text: string }

export const listPreviewQuery = ({ id, text }: CardList, choice: Pick<ListInput, 'to' | 'folders'>) =>
  queryOptions({
    queryKey: ['import', 'list', id, choice],
    queryFn: () =>
      send<ListPreview>('POST', '/api/entries/import/preview', { text, ...choice, onlyMissing: true }, FILE_LIMIT),
    placeholderData: keepPreviousData,
    retry: false,
  })

export function useImportList(onImported: () => void) {
  const undo = useChange((result: ListResult) => send('POST', '/api/entries/import/undo', result, FILE_LIMIT))
  return useChange(
    (input: ListInput) => send<ListResult>('POST', '/api/entries/import', input, FILE_LIMIT),
    (result) => {
      onImported()
      const [added, redated] = [countCards(result.copies), countCards(result.redated)]
      const message = added === 0 && redated > 0 ? t.datesTaken(formatCards(redated)) : t.imported(formatCards(added))
      showUndo(message, () => undo.mutate(result), LONG_VISIBLE_MS)
    },
  )
}
