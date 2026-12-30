import { Link } from '@tanstack/react-router'
import { CoverStrip } from '../../components/CoverStrip.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import type { Collection } from '../../shared/collections.ts'
import classes from './AllCardsTile.module.css'
import tile from './CollectionTile.module.css'
import { coversOf } from './coversOf.ts'

type Props = { collections: Collection[]; cards: number; value: number }

export function AllCardsTile({ collections, cards, value }: Props) {
  return (
    <Link className={`${tile.tile} ${classes.tile}`} to="/collections/$collectionId" params={{ collectionId: 'all' }}>
      <span className={tile.art}>
        <CoverStrip covers={coversOf(collections)} />
      </span>
      <span className={tile.text}>
        <span className={tile.name}>{collectionName()}</span>
        <span className={tile.details}>
          <span>{formatCards(cards)}</span>
          <span>{formatPrice(value)}</span>
        </span>
      </span>
    </Link>
  )
}
