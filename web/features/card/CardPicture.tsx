import { Button } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'
import { useState } from 'react'
import type { CardDetail } from '../../../shared/api.ts'
import type { CollectionColor } from '../../../shared/collections.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { Mat } from '../../components/Mat.tsx'
import { useIsWide } from '../../useIsWide.ts'
import classes from './CardPicture.module.css'
import { t } from './messages.ts'
import { useSwipe } from './useSwipe.ts'

export type Side = 'left' | 'right'

type Props = {
  card: CardDetail
  /** Of the collection that cards go to. On phones the card lies on a mat of this color. */
  color: CollectionColor
  /** Where the card comes in after a swipe. */
  from: Side | undefined
  onPrevious: (() => void) | undefined
  onNext: (() => void) | undefined
}

export function CardPicture({ card, color, from, onPrevious, onNext }: Props) {
  const isWide = useIsWide()
  const [side, setSide] = useState(0)
  const { offset, handlers } = useSwipe({ onPrevious, onNext })
  const picture = (
    <div className={classes.picture} data-swipe data-from={from} {...handlers}>
      <div
        className={classes.card}
        data-moving={offset !== 0 || undefined}
        style={{ transform: offset ? `translateX(${offset}px) rotate(${offset / 40}deg)` : undefined }}
      >
        <CardImage src={card.images[side]} card={card} />
      </div>
    </div>
  )
  return (
    <>
      {isWide ? picture : <Mat color={color}>{picture}</Mat>}
      {card.images.length > 1 && (
        <Button
          fullWidth
          mt="sm"
          variant="default"
          leftSection={<IconRefresh size={16} />}
          onClick={() => setSide(1 - side)}
        >
          {t.turnOver}
        </Button>
      )}
    </>
  )
}
