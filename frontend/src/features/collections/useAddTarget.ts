import { useQuery } from '@tanstack/react-query'
import { collectionsQuery } from '../../api/collections.ts'
import { UNSORTED } from '../../shared/collections.ts'
import { useAddDefaults } from '../card/useAddDefaults.ts'

/** The user's own collection that new cards go into, if one was chosen and still exists. */
export function useAddTarget() {
  const [{ collectionId }] = useAddDefaults()
  return useQuery(collectionsQuery).data?.find(({ id }) => id === collectionId && id !== UNSORTED)
}
