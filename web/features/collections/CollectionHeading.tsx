import { Button, Group } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconFileImport } from '@tabler/icons-react'
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { PageTitle } from '../../components/PageTitle.tsx'
import { collectionName } from '../../format.ts'
import { CollectionMenu } from './CollectionMenu.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { t } from './messages.tsx'

type Props = { collection: Collection | undefined; children: ReactNode }

/** Without a collection the page shows all cards. */
export function CollectionHeading({ collection, children }: Props) {
  const navigate = useNavigate()
  const [importing, importActions] = useDisclosure(false)
  return (
    <Group mb="md" wrap="nowrap">
      <PageTitle back={{ to: '/collections', label: t.backToCollections }}>{collectionName(collection)}</PageTitle>
      {children}
      {collection && collection.id !== UNSORTED && (
        <>
          <Button variant="default" leftSection={<IconFileImport size={18} />} onClick={importActions.open}>
            {t.importCards}
          </Button>
          <ImportDialog opened={importing} onClose={importActions.close} collection={collection} />
        </>
      )}
      <CollectionMenu collection={collection} onDeleted={() => void navigate({ to: '/collections' })} />
    </Group>
  )
}
