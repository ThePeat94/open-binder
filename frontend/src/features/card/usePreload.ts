import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { cardQuery } from '../../api/cards.ts'

/** Going through the cards should not have to wait for the next one. */
export function usePreload(previousId: string | undefined, nextId: string | undefined) {
  const client = useQueryClient()
  useEffect(() => {
    for (const id of [previousId, nextId]) {
      if (!id) continue
      void client.ensureQueryData(cardQuery(id)).then(
        ({ images: [front] }) => {
          if (front) new Image().src = front
        },
        () => {},
      )
    }
  }, [client, previousId, nextId])
}
