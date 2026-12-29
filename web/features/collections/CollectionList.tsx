import { SegmentedControl } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { collectionName, formatCards, formatCount, formatPrice, formatShare } from '../../format.ts'
import classes from './CollectionList.module.css'
import { onHover } from './hover.ts'
import { t } from './messages.tsx'
import { ShareRing } from './ShareRing.tsx'
import { addShares, groupCollections, type Measure, sharesOf, toSlices } from './shares.ts'

type Totals = Pick<Collection, Measure>

/** The list is also the legend of the ring. */
export function CollectionList({ collections, total }: { collections: Collection[]; total: Totals }) {
  const [measure, setMeasure] = useLocalStorage<Measure>({
    key: 'collection-shares',
    defaultValue: 'cards',
    getInitialValueInEffect: false,
  })
  const [highlighted, setHighlighted] = useState<number[]>([])

  const groups = groupCollections(collections)
  const isSplit = groups.flatMap(({ ids }) => ids).length > 1
  const shares = sharesOf(collections, measure)

  const list = (
    <ul className={classes.list}>
      {total.cards > 0 && <Row id="all" name={collectionName()} {...total} />}
      {collections
        .filter(({ id, cards }) => id !== UNSORTED || cards > 0)
        .map((collection) => {
          const { id } = collection
          const share = isSplit && {
            color: groups.find(({ ids }) => ids.includes(id))?.color,
            percent: shares.get(id) ?? 0,
            measure,
            isHighlighted: highlighted.includes(id),
            onHighlight: (isOn: boolean) => setHighlighted(isOn ? [id] : []),
          }
          return <Row key={id} {...collection} name={collectionName(collection)} share={share} />
        })}
    </ul>
  )
  if (!isSplit) return list

  const [first, ...others] = collections.filter(({ id }) => highlighted.includes(id))
  const middle = first
    ? {
        amount: formatShare(addShares(shares, highlighted)),
        label: others.length ? t.others(highlighted.length) : collectionName(first),
      }
    : {
        amount: measure === 'cards' ? formatCount(total.cards) : formatPrice(total.value),
        label: t.measure[measure],
      }
  return (
    <div className={classes.shares}>
      <div className={classes.columns}>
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
        {list}
      </div>
    </div>
  )
}

type RowProps = Totals & {
  id: number | 'all'
  name: string
  share?:
    | false
    | {
        color: string | undefined
        percent: number
        measure: Measure
        isHighlighted: boolean
        onHighlight: (isOn: boolean) => void
      }
}

function Row({ id, name, cards, value, share }: RowProps) {
  return (
    <li>
      <Link
        className={classes.row}
        to="/collections/$collectionId"
        params={{ collectionId: String(id) }}
        {...(share && {
          'data-share': true,
          'data-highlighted': share.isHighlighted || undefined,
          onFocus: () => share.onHighlight(true),
          onBlur: () => share.onHighlight(false),
          ...onHover(share.onHighlight),
        })}
      >
        {share && <span className={classes.mark} style={{ background: share.color }} />}
        <span className={classes.name}>{name}</span>
        <span className={classes.cards}>{formatCards(cards)}</span>
        {share && (
          <span className={classes.percent}>
            <strong>{formatShare(share.percent)}</strong> {t.ofTotal[share.measure]}
          </span>
        )}
        <span className={`${classes.value} numbers`}>{formatPrice(value)}</span>
      </Link>
    </li>
  )
}
