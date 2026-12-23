import { ActionIcon, Button, Group, Menu, Modal, Text, TextInput } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconDots, IconPencil, IconTrash } from '@tabler/icons-react'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { useDeleteCollection, useRenameCollection } from '../../api/collections.ts'
import { PageTitle } from '../../components/PageTitle.tsx'
import { formatCards } from '../../format.ts'

/** Without a collection the page shows all cards, which can't be renamed or deleted. */
export function CollectionHeading({ collection }: { collection: Collection | undefined }) {
  const [renaming, renameActions] = useDisclosure(false)
  const [deleting, deleteActions] = useDisclosure(false)
  return (
    <Group mb="md" wrap="nowrap">
      <PageTitle back={{ to: '/sammlung', label: 'Zur Übersicht' }}>{collection?.name ?? 'Alle Karten'}</PageTitle>
      {collection && (
        <>
          <Menu position="bottom-end">
            <Menu.Target>
              <ActionIcon aria-label="Kollektion bearbeiten">
                <IconDots size={20} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconPencil size={16} />} onClick={renameActions.open}>
                Umbenennen
              </Menu.Item>
              <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={deleteActions.open}>
                Löschen
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
          <Modal opened={renaming} onClose={renameActions.close} title="Kollektion umbenennen">
            <RenameForm collection={collection} onDone={renameActions.close} />
          </Modal>
          <Modal opened={deleting} onClose={deleteActions.close} title={`„${collection.name}“ löschen?`}>
            <DeleteForm collection={collection} onCancel={deleteActions.close} />
          </Modal>
        </>
      )}
    </Group>
  )
}

function RenameForm({ collection, onDone }: { collection: Collection; onDone: () => void }) {
  const [name, setName] = useState(collection.name)
  const rename = useRenameCollection(onDone)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        rename.mutate({ id: collection.id, name: name.trim() })
      }}
    >
      <TextInput
        label="Name"
        data-autofocus
        maxLength={80}
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
      />
      <Group justify="flex-end" mt="md">
        <Button type="submit" disabled={!name.trim()} loading={rename.isPending}>
          Umbenennen
        </Button>
      </Group>
    </form>
  )
}

function DeleteForm({ collection, onCancel }: { collection: Collection; onCancel: () => void }) {
  const navigate = useNavigate()
  const remove = useDeleteCollection(() => void navigate({ to: '/sammlung' }))
  return (
    <>
      <Text>
        {collection.cards > 0
          ? `Dabei gehen die Einträge für ${formatCards(collection.cards)} verloren. Das lässt sich nicht rückgängig machen.`
          : 'Die Kollektion ist leer.'}
      </Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" data-autofocus onClick={onCancel}>
          Abbrechen
        </Button>
        <Button color="red" loading={remove.isPending} onClick={() => remove.mutate(collection.id)}>
          Kollektion löschen
        </Button>
      </Group>
    </>
  )
}
