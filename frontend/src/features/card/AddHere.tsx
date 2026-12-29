import { createContext, type ReactNode, useState } from 'react'

type Here = { collectionId: number; choose: (collectionId: number) => void }

export const HereContext = createContext<Here | null>(null)

/** On the page of a collection cards go there first. Another choice made here leaves the one for the card search alone. */
export function AddHere({ collectionId, children }: { collectionId: number; children: ReactNode }) {
  const [chosen, choose] = useState(collectionId)
  return <HereContext value={{ collectionId: chosen, choose }}>{children}</HereContext>
}
