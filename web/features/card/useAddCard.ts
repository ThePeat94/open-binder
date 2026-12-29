import { useQuery } from '@tanstack/react-query'
import { useContext } from 'react'
import type { CardSummary } from '../../../shared/api.ts'
import { UNSORTED } from '../../../shared/collections.ts'
import { useAddEntry } from '../../api/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { fullName } from '../../format.ts'
import { useStable } from '../../useStable.ts'
import { HereContext } from './AddHere.tsx'
import { pickFinish, useAddDefaults } from './useAddDefaults.ts'

/** Adds one copy to the collection of the page or else to the one that the person chose last. */
export function useAddCard() {
  const { data: collections = [] } = useQuery(collectionsQuery)
  const [defaults, setDefaults] = useAddDefaults()
  const addEntry = useAddEntry()
  const here = useContext(HereContext)
  const chosen = here ? here.collectionId : defaults.collectionId
  const target = collections.find(({ id }) => id === chosen) ?? collections.find(({ id }) => id === UNSORTED)
  const choose = here?.choose ?? ((collectionId: number) => setDefaults({ ...defaults, collectionId }))
  const add = useStable(
    ({ id, name, flavorName, finishes }: Pick<CardSummary, 'id' | 'name' | 'flavorName' | 'finishes'>) =>
      addEntry.mutate({
        ...defaults,
        finish: pickFinish(finishes, defaults.finish),
        collectionId: target?.id ?? chosen ?? UNSORTED,
        cardId: id,
        cardName: fullName({ name, flavorName }),
      }),
  )
  return { collections, target, choose, defaults, setDefaults, add }
}
