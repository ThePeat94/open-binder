import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { collectionsQuery } from '../../api/collections.ts'
import { countCards } from '../../api/entries.ts'
import { HowMany } from '../../components/HowMany.tsx'
import { formatCards } from '../../format.ts'
import type { Collection, Copy } from '../../shared/collections.ts'
import { ChooseCollection } from './ChooseCollection.tsx'
import classes from './MoveCopies.module.css'
import { t } from './messages.tsx'

type Props = {
  opened: boolean
  onClose: () => void
  copies: Copy[]
  onMove: (to: Collection, copies: Copy[]) => void
}

/** Asks where the copies go, and how many of them when they are all equal. */
export function MoveCopies({ opened, onClose, copies, onMove }: Props) {
  const collections = useQuery(collectionsQuery).data ?? []
  const [part, setPart] = useState<number>()
  const [first] = copies
  const several = first && copies.length === 1 && first.quantity > 1 ? first : undefined
  const quantity = several && Math.min(part ?? several.quantity, several.quantity)
  const moved = several && quantity ? [{ ...several, quantity }] : copies
  return (
    <ChooseCollection
      opened={opened}
      onClose={() => {
        setPart(undefined)
        onClose()
      }}
      title={t.moveCards(formatCards(countCards(moved)))}
      createLabel={t.createAndMove}
      collections={collections.filter(({ id }) => copies.some(({ collectionId }) => collectionId !== id))}
      onChoose={(to) => onMove(to, moved)}
    >
      {several && quantity && (
        <div className={classes.howMany}>
          <HowMany label={t.howMany} value={quantity} max={several.quantity} onChange={setPart} />
        </div>
      )}
    </ChooseCollection>
  )
}
