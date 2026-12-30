import { Tooltip } from '@mantine/core'
import { memo } from 'react'
import { CardImage } from '../../components/CardImage.tsx'
import { EmptySleeve } from '../../components/EmptySleeve.tsx'
import { fullName } from '../../format.ts'
import { useStable } from '../../useStable.ts'
import { t } from './messages.ts'
import classes from './PocketPage.module.css'
import type { Page } from './pages.ts'
import { cardIn, type Pocket, type PocketCard } from './pockets.ts'

type Props = {
  /** Where the page is, for example "Sheet 5 back". */
  place: string
  pockets: Page<Pocket>
  selectedId: string
  onOpen: (cardId: string) => void
}

export function PocketPage({ onOpen, selectedId, ...props }: Props) {
  const open = useStable(onOpen)
  const isHere = props.pockets.some((pocket) => cardIn(pocket)?.card.id === selectedId)
  return <Pockets {...props} selectedId={isHere ? selectedId : ''} onOpen={open} />
}

const Pockets = memo(function Pockets({ place, pockets, selectedId, onOpen }: Props) {
  return (
    <ol className={classes.page}>
      {pockets.map(cardIn).map((pocket, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a pocket stays where it is
        <li key={index} className={classes.pocket} data-foil={pocket?.isFoil || undefined}>
          {pocket && (
            <Tooltip
              label={
                <>
                  <strong>{t.pocket(place, index + 1)}</strong>
                  <br />
                  {describe(pocket)}
                </>
              }
            >
              <button
                type="button"
                className={classes.card}
                data-card={pocket.card.id}
                aria-current={pocket.card.id === selectedId ? 'true' : undefined}
                aria-label={`${t.pocket(place, index + 1)}: ${describe(pocket)}`}
                onClick={() => onOpen(pocket.card.id)}
              >
                {pocket.isMissing ? (
                  <EmptySleeve
                    below={<span className={`${classes.number} numbers`}>{pocket.card.collectorNumber}</span>}
                  >
                    <CardImage src={pocket.card.image} card={pocket.card} />
                  </EmptySleeve>
                ) : (
                  <CardImage src={pocket.card.image} card={pocket.card} />
                )}
                {!!pocket.bulk && <span className={`${classes.bulk} numbers`}>+{pocket.bulk}</span>}
              </button>
            </Tooltip>
          )}
        </li>
      ))}
    </ol>
  )
})

const describe = ({ card, note, isMissing, bulk }: PocketCard) =>
  [fullName(card), note, isMissing && t.missing, bulk && t.forBulk(bulk)].filter(Boolean).join(', ')
