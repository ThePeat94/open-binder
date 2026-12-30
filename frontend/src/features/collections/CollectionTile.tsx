import { IconPinFilled } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { CoverArt } from '../../components/CoverArt.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import type { Collection } from '../../shared/collections.ts'
import classes from './CollectionTile.module.css'

export function CollectionTile({ collection }: { collection: Collection }) {
  const { id, color, cover, cards, value, pinned } = collection
  return (
    <Link
      className={classes.tile}
      data-color={color}
      to="/collections/$collectionId"
      params={{ collectionId: String(id) }}
    >
      <span className={classes.art}>
        <CoverArt cover={cover} />
      </span>
      {pinned && <IconPinFilled className={classes.pin} size={17} aria-hidden />}
      <span className={classes.text}>
        <span className={classes.name}>{collectionName(collection)}</span>
        <span className={classes.details}>
          <span>{formatCards(cards)}</span>
          <span>{formatPrice(value)}</span>
        </span>
      </span>
    </Link>
  )
}
