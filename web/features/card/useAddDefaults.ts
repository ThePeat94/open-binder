import { useLocalStorage } from '@mantine/hooks'
import type { Condition, Finish, Language } from '../../../shared/collections.ts'

export type CopyKind = { finish: Finish; language: Language; condition: Condition }
export type AddDefaults = CopyKind & { collectionId?: number }

/** What the user chose last when adding a card. */
export function useAddDefaults() {
  return useLocalStorage<AddDefaults>({
    key: 'add-defaults',
    defaultValue: { finish: 'nonfoil', language: 'en', condition: 'near_mint' },
    getInitialValueInEffect: false,
  })
}

/** The wanted finish if the printing exists in it, otherwise the one it has. */
export const pickFinish = (finishes: Finish[], wanted: Finish): Finish =>
  finishes.includes(wanted) ? wanted : (finishes[0] ?? 'nonfoil')
