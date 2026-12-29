import { readLocalStorageValue } from '@mantine/hooks'
import type { Condition, Finish, Language } from '../../shared/collections.ts'
import { useStored } from '../../useStored.ts'

export type CopyKind = { finish: Finish; language: Language; condition: Condition }
export type AddDefaults = CopyKind & { collectionId?: number }

const KEY = 'add-defaults'
const DEFAULTS: AddDefaults = { finish: 'nonfoil', language: 'en', condition: 'near_mint' }

/** What the user chose last when adding a card. */
export const useAddDefaults = () => useStored(KEY, DEFAULTS)
export const readAddDefaults = () => readLocalStorageValue({ key: KEY, defaultValue: DEFAULTS })

/** The wanted finish if the printing exists in it, otherwise the one it has. */
export const pickFinish = (finishes: Finish[], wanted: Finish): Finish =>
  finishes.includes(wanted) ? wanted : (finishes[0] ?? 'nonfoil')
