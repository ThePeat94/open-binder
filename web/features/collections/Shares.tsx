import { SegmentedControl } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { collectionName, formatCount, formatPrice, formatShare } from '../../format.ts'
import { onHover } from './hover.ts'
import { t } from './messages.tsx'
import { ShareRing } from './ShareRing.tsx'
import classes from './Shares.module.css'
import { addShares, type Measure, type ShareGroup, sharesOf, toSlices } from './shares.ts'

type Props = {
  collections: Collection[]
  /** From `groupCollections`, two or more. */
  groups: ShareGroup[]
  total: Pick<Collection, Measure>
}

/** How much each collection makes up, as a ring with the names beside it. */
export function Shares({ collections, groups, total }: Props) {
  const [measure, setMeasure] = useLocalStorage<Measure>({
    key: 'collection-shares',
    defaultValue: 'cards',
    getInitialValueInEffect: false,
  })
  const [highlighted, setHighlighted] = useState<number[]>([])
  const shares = sharesOf(collections, measure)
  const nameOf = ({ ids: [id, ...others] }: ShareGroup) =>
    others.length ? t.others(others.length + 1) : collectionName(collections.find((candidate) => candidate.id === id))

  const chosen = groups.find(({ ids }) => ids.some((id) => highlighted.includes(id)))
  const middle = chosen
    ? { amount: formatShare(addShares(shares, chosen.ids)), label: nameOf(chosen) }
    : {
        amount: measure === 'cards' ? formatCount(total.cards) : formatPrice(total.value),
        label: t.measure[measure],
      }
  return (
    <div className={classes.shares}>
      <div className={classes.chart}>
        <ShareRing
          slices={toSlices(groups, shares)}
          highlighted={highlighted}
          onHighlight={setHighlighted}
          {...middle}
        />
        <SegmentedControl
          aria-label={t.sharesBy}
          fullWidth
          value={measure}
          onChange={(value) => setMeasure(value as Measure)}
          data={[
            { value: 'cards', label: t.measure.cards },
            { value: 'value', label: t.measure.value },
          ]}
        />
      </div>
      <ul className={classes.legend}>
        {groups.map((group) => {
          const { color, ids } = group
          const highlight = (isOn: boolean) => setHighlighted(isOn ? ids : [])
          const row = {
            className: classes.row,
            'data-highlighted': group === chosen || undefined,
            ...onHover(highlight),
            children: (
              <>
                <span className={classes.mark} style={{ background: color }} />
                <span className={classes.name}>{nameOf(group)}</span>
                <span className={`${classes.percent} numbers`}>{formatShare(addShares(shares, ids))}</span>
              </>
            ),
          }
          return (
            <li key={color + ids[0]}>
              {ids.length > 1 ? (
                <span {...row} />
              ) : (
                <Link
                  {...row}
                  to="/collections/$collectionId"
                  params={{ collectionId: String(ids[0]) }}
                  onFocus={() => highlight(true)}
                  onBlur={() => highlight(false)}
                />
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
