import { useCallback, useRef } from 'react'

/** Always calls the latest function but stays the same one itself, so that a `memo` does not render again for it. */
export function useStable<Args extends unknown[]>(handler: (...args: Args) => void): (...args: Args) => void {
  const latest = useRef(handler)
  latest.current = handler
  return useCallback((...args: Args) => latest.current(...args), [])
}
