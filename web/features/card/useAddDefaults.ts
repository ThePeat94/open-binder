import { readLocalStorageValue, useLocalStorage } from '@mantine/hooks'
import type { Condition, Finish, Language } from '../../../shared/collections.ts'

export type CopyKind = { finish: Finish; language: Language; condition: Condition }
export type AddDefaults = CopyKind & { collectionId?: number }

const stored = {
  key: 'add-defaults',
  defaultValue: { finish: 'nonfoil', language: 'en', condition: 'near_mint' } as AddDefaults,
}

/** What the user chose last when adding a card. */
export const useAddDefaults = () => useLocalStorage({ ...stored, getInitialValueInEffect: false })
export const readAddDefaults = () => readLocalStorageValue(stored)

/** The wanted finish if the printing exists in it, otherwise the one it has. */
export const pickFinish = (finishes: Finish[], wanted: Finish): Finish =>
  finishes.includes(wanted) ? wanted : (finishes[0] ?? 'nonfoil')
