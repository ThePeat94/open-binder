import { memo } from 'react'
import { CardImage } from '../../components/CardImage.tsx'
import { fullName } from '../../format.ts'
import { useStable } from '../../useStable.ts'
import type { PocketCard } from './BinderView.tsx'
import { t } from './messages.ts'
import classes from './PocketPage.module.css'
import type { Page } from './pages.ts'

type Props = { page: number; pockets: Page<PocketCard>; selectedId: string; onOpen: (cardId: string) => void }

export function PocketPage({ onOpen, selectedId, ...props }: Props) {
  const open = useStable(onOpen)
  const isHere = props.pockets.some((pocket) => pocket?.card.id === selectedId)
  return <Pockets {...props} selectedId={isHere ? selectedId : ''} onOpen={open} />
}

const Pockets = memo(function Pockets({ page, pockets, selectedId, onOpen }: Props) {
  return (
    <ol className={classes.page}>
      {pockets.map((pocket, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a pocket stays where it is
        <li key={index} className={classes.pocket} data-foil={pocket?.isFoil || undefined}>
          {pocket && (
            <button
              type="button"
              className={classes.card}
              data-card={pocket.card.id}
              data-missing={pocket.isMissing || undefined}
              aria-current={pocket.card.id === selectedId ? 'true' : undefined}
              aria-label={`${t.pocket(page, index + 1)}: ${describe(pocket)}`}
              onClick={() => onOpen(pocket.card.id)}
            >
              <CardImage src={pocket.card.image} card={pocket.card} />
              {pocket.isMissing && <span className={`${classes.number} numbers`}>{pocket.card.collectorNumber}</span>}
              {pocket.count > 1 && <span className={`${classes.count} numbers`}>{pocket.count}×</span>}
            </button>
          )}
        </li>
      ))}
    </ol>
  )
})

const describe = ({ card, count, note, isMissing }: PocketCard) =>
  [`${count > 1 ? `${count}× ` : ''}${fullName(card)}`, note, isMissing && t.missing].filter(Boolean).join(', ')
