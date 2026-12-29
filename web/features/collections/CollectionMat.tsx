import { ActionIcon, Button, Spoiler } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconArrowLeft, IconFileImport, IconScan, IconSearch } from '@tabler/icons-react'
import { Link, useNavigate } from '@tanstack/react-router'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { useAddAllToCollection } from '../../api/collections.ts'
import { Mat } from '../../components/Mat.tsx'
import buttons from '../../components/matButtons.module.css'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import { useAddDefaults } from '../card/useAddDefaults.ts'
import { AddToCollection } from './AddToCollection.tsx'
import classes from './CollectionMat.module.css'
import { CollectionMenu } from './CollectionMenu.tsx'
import { CoverStrip } from './CoverStrip.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { t } from './messages.tsx'

/** Without a collection the page is about all of them. */
type Props = { collection: Collection | undefined; collections: Collection[] }

export function CollectionMat({ collection, collections }: Props) {
  const navigate = useNavigate()
  const shown = collection ? [collection] : collections
  const cards = shown.reduce((sum, { cards }) => sum + cards, 0)
  const value = shown.reduce((sum, { value }) => sum + value, 0)
  const artist = collection?.cover?.artist
  return (
    <Mat color={collection?.color ?? 'teal'} cover={collection?.cover ?? null}>
      {!collection && (
        <div className={classes.covers}>
          <CoverStrip collections={collections} />
        </div>
      )}
      <div className={classes.content}>
        <div className={classes.title}>
          <ActionIcon component={Link} to="/collections" className={classes.back} aria-label={t.backToCollections}>
            <IconArrowLeft size={22} />
          </ActionIcon>
          <h1>{collectionName(collection)}</h1>
        </div>
        <CollectionMenu
          collection={collection}
          className={classes.menu}
          onDeleted={() => void navigate({ to: '/collections' })}
        />
        <p className={classes.numbers}>
          {formatCards(cards)}, {formatPrice(value)}
        </p>
        {collection?.note && (
          <Spoiler
            className={classes.note}
            classNames={{ control: classes.more }}
            maxHeight={52}
            showLabel={t.showWholeNote}
            hideLabel={t.showLess}
          >
            {collection.note}
          </Spoiler>
        )}
        <div className={classes.actions}>
          {collection?.id === UNSORTED && cards > 0 ? (
            <SortCards cards={cards} />
          ) : (
            <AddCards collection={collection} />
          )}
        </div>
        {artist && <small className={classes.credit}>{t.artBy(artist)}</small>}
      </div>
    </Mat>
  )
}

function SortCards({ cards }: { cards: number }) {
  const addAll = useAddAllToCollection(UNSORTED)
  return (
    <>
      <p>{t.unsorted}</p>
      <AddToCollection
        className={`${buttons.main} ${classes.action}`}
        cards={cards}
        loading={addAll.isPending}
        onChoose={(to) => addAll.mutate({ to })}
      >
        {t.addAll}
      </AddToCollection>
    </>
  )
}

function AddCards({ collection }: Pick<Props, 'collection'>) {
  const [importing, importActions] = useDisclosure(false)
  const [, setDefaults] = useAddDefaults()
  /** From now on cards go into this collection unless the user chooses another one. */
  const aimHere = () => collection && setDefaults((defaults) => ({ ...defaults, collectionId: collection.id }))
  return (
    <>
      <Button
        component={Link}
        to="/scan"
        className={`${buttons.main} ${classes.action}`}
        aria-label={t.scanCards}
        leftSection={<IconScan size={19} />}
        onClick={aimHere}
      >
        <Label long={t.scanCards} short={t.scan} />
      </Button>
      <Button
        component={Link}
        to="/cards"
        className={`${buttons.other} ${classes.action}`}
        aria-label={t.findCards}
        leftSection={<IconSearch size={18} />}
        onClick={aimHere}
      >
        <Label long={t.findCards} short={t.find} />
      </Button>
      <Button
        className={`${buttons.other} ${classes.action}`}
        aria-label={t.importCards}
        leftSection={<IconFileImport size={18} />}
        onClick={importActions.open}
      >
        <Label long={t.importCards} short={t.import} />
      </Button>
      <ImportDialog
        opened={importing}
        onClose={importActions.close}
        {...(collection && collection.id !== UNSORTED && { collection })}
      />
    </>
  )
}

/** The three buttons have to fit beside each other on a phone. */
const Label = ({ long, short }: { long: string; short: string }) => (
  <>
    <span className={classes.long}>{long}</span>
    <span className={classes.short}>{short}</span>
  </>
)
