import { Link } from '@tanstack/react-router'
import type { Collection } from '../../../shared/collections.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import classes from './AllCardsTile.module.css'
import tile from './CollectionTile.module.css'

const COVERS = 5

type Props = { collections: Collection[]; cards: number; value: number }

/** Leads to the cards of all collections, whose covers stand next to each other in it. */
export function AllCardsTile({ collections, cards, value }: Props) {
  const covers = collections.flatMap(({ id, cover }) => (cover ? [{ id, cover }] : []))
  return (
    <Link className={`${tile.tile} ${classes.tile}`} to="/collections/$collectionId" params={{ collectionId: 'all' }}>
      <span className={classes.covers}>
        {covers.slice(0, COVERS).map(({ id, cover }) => (
          <span key={id} className={classes.cover}>
            <span className={classes.art}>
              <CoverArt cover={cover} />
            </span>
          </span>
        ))}
      </span>
      <span className={tile.name}>{collectionName()}</span>
      <span className={tile.details}>
        <span>{formatCards(cards)}</span>
        <span>{formatPrice(value)}</span>
      </span>
    </Link>
  )
}
