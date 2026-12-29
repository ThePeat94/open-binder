import { useLocalStorage } from '@mantine/hooks'

/** A setting that stays on this device. It is known from the first moment, so that nothing flickers. */
export const useStored = <T>(key: string, defaultValue: T) =>
  useLocalStorage<T>({ key, defaultValue, getInitialValueInEffect: false })
