import { Button, Text, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { useCreateCollection } from '../../api/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import classes from './CollectionsPage.module.css'

export function CollectionsPage() {
  const navigate = useNavigate()
  const collections = useQuery(collectionsQuery)
  const [name, setName] = useState('')
  const create = useCreateCollection(({ id }) =>
    navigate({ to: '/sammlung/$collectionId', params: { collectionId: String(id) } }),
  )

  const list = collections.data ?? []
  const cards = list.reduce((sum, collection) => sum + collection.cards, 0)
  const value = list.reduce((sum, collection) => sum + collection.value, 0)

  return (
    <AppFrame header={<PageTitle>Sammlung</PageTitle>}>
      <div className={classes.page}>
        {collections.isError && <LoadError error={collections.error} onRetry={() => void collections.refetch()} />}
        {collections.isSuccess && (
          <>
            {cards > 0 && (
              <p className={classes.total}>
                <strong className="mono">{formatPrice(value)}</strong> für {formatCards(cards)}
              </p>
            )}
            {cards === 0 && (
              <Text mb="lg">
                Hier siehst du, was du besitzt. Leg eine Kollektion an, zum Beispiel für einen Ordner oder eine Box, und
                füge Karten über die <Link to="/karten">Kartensuche</Link> hinzu.
              </Text>
            )}
            <ul className={classes.list}>
              {list.length > 1 && <Row id="alle" collection={{ name: 'Alle Karten', cards, value }} />}
              {list.map((collection) => (
                <Row key={collection.id} id={String(collection.id)} collection={collection} />
              ))}
            </ul>
            <form
              className={classes.create}
              onSubmit={(event) => {
                event.preventDefault()
                if (name.trim()) create.mutate(name.trim())
              }}
            >
              <TextInput
                aria-label="Name der neuen Kollektion"
                placeholder="Roter Ordner, Commander-Box …"
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
              <Button
                type="submit"
                variant={list.length ? 'default' : 'filled'}
                leftSection={<IconPlus size={16} />}
                disabled={!name.trim()}
                loading={create.isPending}
              >
                Kollektion anlegen
              </Button>
            </form>
          </>
        )}
      </div>
    </AppFrame>
  )
}

function Row({ id, collection }: { id: string; collection: Pick<Collection, 'name' | 'cards' | 'value'> }) {
  return (
    <li>
      <Link className={classes.row} to="/sammlung/$collectionId" params={{ collectionId: id }}>
        <span className={classes.name}>{collection.name}</span>
        <span className={classes.cards}>{formatCards(collection.cards)}</span>
        <span className={`${classes.value} mono`}>{formatPrice(collection.value)}</span>
      </Link>
    </li>
  )
}
