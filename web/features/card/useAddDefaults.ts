import { useLocalStorage } from '@mantine/hooks'
import type { Condition, Finish, Language } from '../../../shared/collections.ts'

export type AddDefaults = { collectionId?: number; finish: Finish; language: Language; condition: Condition }

/** What the user chose last when adding a card. */
export function useAddDefaults() {
  return useLocalStorage<AddDefaults>({
    key: 'add-defaults',
    defaultValue: { finish: 'nonfoil', language: 'en', condition: 'near_mint' },
    getInitialValueInEffect: false,
  })
}
