import { ActionIcon, Button, Group, Menu, Modal, TextInput } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconClipboardText, IconDots, IconPencil } from '@tabler/icons-react'
import { useState } from 'react'
import type { Deck, DeckDetail } from '../../../shared/decks.ts'
import { useUpdateDeck } from '../../api/decks.ts'
import { PageTitle } from '../../components/PageTitle.tsx'

export function DeckHeading({ deck, onImport }: { deck: DeckDetail; onImport: () => void }) {
  const [renaming, renameActions] = useDisclosure(false)
  return (
    <>
      <PageTitle back={{ to: '/decks', label: 'Zu allen Decks' }}>{deck.name}</PageTitle>
      <Menu position="bottom-end" width={240}>
        <Menu.Target>
          <ActionIcon aria-label="Deck bearbeiten">
            <IconDots size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconClipboardText size={16} />} onClick={onImport}>
            Liste einfügen
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item leftSection={<IconPencil size={16} />} onClick={renameActions.open}>
            Umbenennen
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Modal opened={renaming} onClose={renameActions.close} title="Deck umbenennen">
        <RenameForm deck={deck} onDone={renameActions.close} />
      </Modal>
    </>
  )
}

function RenameForm({ deck, onDone }: { deck: Deck; onDone: () => void }) {
  const [name, setName] = useState(deck.name)
  const update = useUpdateDeck(deck.id, onDone)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        update.mutate({ name: name.trim() })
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
        <Button type="submit" disabled={!name.trim()} loading={update.isPending}>
          Umbenennen
        </Button>
      </Group>
    </form>
  )
}
