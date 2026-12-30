import { createContext, type ReactNode, useState } from 'react'

type Here = {
  /** The collection whose page is open. */
  collectionId: number
  /** Where cards go. */
  targetId: number
  choose: (collectionId: number) => void
}

export const HereContext = createContext<Here | null>(null)

/** On the page of a collection cards go there first. Another choice made here leaves the one for the card search alone. */
export function AddHere({ collectionId, children }: { collectionId: number; children: ReactNode }) {
  const [targetId, choose] = useState(collectionId)
  return <HereContext value={{ collectionId, targetId, choose }}>{children}</HereContext>
}
