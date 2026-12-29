import { Link } from '@tanstack/react-router'
import type { Collection } from '../../../shared/collections.ts'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import classes from './AllCardsTile.module.css'
import tile from './CollectionTile.module.css'
import { CoverStrip } from './CoverStrip.tsx'

type Props = { collections: Collection[]; cards: number; value: number }

export function AllCardsTile({ collections, cards, value }: Props) {
  return (
    <Link className={`${tile.tile} ${classes.tile}`} to="/collections/$collectionId" params={{ collectionId: 'all' }}>
      <span className={tile.art}>
        <CoverStrip collections={collections} />
      </span>
      <span className={tile.name}>{collectionName()}</span>
      <span className={tile.details}>
        <span>{formatCards(cards)}</span>
        <span>{formatPrice(value)}</span>
      </span>
    </Link>
  )
}
