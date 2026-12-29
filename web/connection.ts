import { useSyncExternalStore } from 'react'

/** A device is connected until the server says that it does not know it. */
let isConnected = true
const listeners = new Set<() => void>()

export function setConnected(next: boolean): void {
  isConnected = next
  for (const listener of listeners) listener()
}

export const useIsConnected = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => isConnected,
  )
