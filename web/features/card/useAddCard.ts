import { useQuery } from '@tanstack/react-query'
import type { CardSummary } from '../../../shared/api.ts'
import { useAddEntry } from '../../api/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { useStable } from '../../useStable.ts'
import { pickFinish, useAddDefaults } from './useAddDefaults.ts'

/** Adds one copy to the collection that the person chose last. */
export function useAddCard() {
  const { data: collections = [] } = useQuery(collectionsQuery)
  const [defaults, setDefaults] = useAddDefaults()
  const addEntry = useAddEntry()
  const target = collections.find(({ id }) => id === defaults.collectionId) ?? collections[0]
  const add = useStable(({ id, name, finishes }: Pick<CardSummary, 'id' | 'name' | 'finishes'>) =>
    addEntry.mutate({
      ...defaults,
      finish: pickFinish(finishes, defaults.finish),
      collectionId: target?.id,
      cardId: id,
      cardName: name,
    }),
  )
  return { collections, target, defaults, setDefaults, add }
}
