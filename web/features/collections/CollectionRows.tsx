import { IconFolders, IconPinFilled } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { Collection } from '../../../shared/collections.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import { CollectionMenu } from './CollectionMenu.tsx'
import classes from './CollectionRows.module.css'

type Props = { collections: Collection[]; total: Pick<Collection, 'cards' | 'value'> }

/** The same as the tiles, for people with many collections. */
export function CollectionRows({ collections, total }: Props) {
  return (
    <ul className={classes.list}>
      <Row {...total} />
      {collections.map((collection) => (
        <Row key={collection.id} collection={collection} {...collection} />
      ))}
    </ul>
  )
}

type RowProps = Pick<Collection, 'cards' | 'value'> & { collection?: Collection }

function Row({ collection, cards, value }: RowProps) {
  return (
    <li className={classes.item}>
      <Link
        className={classes.row}
        to="/collections/$collectionId"
        params={{ collectionId: String(collection?.id ?? 'all') }}
      >
        <span className={classes.art} data-color={collection?.color}>
          {collection ? <CoverArt cover={collection.cover} /> : <IconFolders size={22} stroke={1.8} aria-hidden />}
        </span>
        <span className={classes.name}>
          <span>{collectionName(collection)}</span>
          {collection?.pinned && <IconPinFilled size={15} aria-hidden />}
        </span>
        <span className={classes.cards}>{formatCards(cards)}</span>
        <span className={`${classes.value} numbers`}>{formatPrice(value)}</span>
      </Link>
      <CollectionMenu collection={collection} />
    </li>
  )
}
