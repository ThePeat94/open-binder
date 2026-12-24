import { ActionIcon, Button, Group, Menu, Modal, TextInput } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconClipboardText, IconCopy, IconCopyPlus, IconDots, IconPencil, IconTrash } from '@tabler/icons-react'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { type Deck, type DeckDetail, MAX_DECK_NAME } from '../../../shared/decks.ts'
import { formatDeckText } from '../../../shared/deckText.ts'
import { useCopyDeck, useDeleteDeck, useUpdateDeck } from '../../api/decks.ts'
import { PageTitle } from '../../components/PageTitle.tsx'
import { copyText } from '../../copyText.ts'

const nameCopy = (name: string) => `${name.slice(0, MAX_DECK_NAME - 10)} (Kopie)`

export function DeckHeading({ deck, onImport }: { deck: DeckDetail; onImport: () => void }) {
  const navigate = useNavigate()
  const [renaming, renameActions] = useDisclosure(false)
  const copy = useCopyDeck(deck.id, ({ id }) =>
    navigate({ to: '/decks/$deckId', params: { deckId: String(id) }, search: {} }),
  )
  const remove = useDeleteDeck(deck, () => void navigate({ to: '/decks' }))
  const isEmpty = deck.list.length === 0
  return (
    <>
      <PageTitle back={{ to: '/decks', label: 'Zu allen Decks' }}>{deck.name}</PageTitle>
      <Menu position="bottom-end" width={250}>
        <Menu.Target>
          <ActionIcon aria-label="Deck bearbeiten">
            <IconDots size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconClipboardText size={16} />} onClick={onImport}>
            Liste einfügen
          </Menu.Item>
          <Menu.Item
            leftSection={<IconCopy size={16} />}
            disabled={isEmpty}
            onClick={() => void copyText(formatDeckText(deck.list), 'Liste mit Set und Nummer kopiert')}
          >
            Liste kopieren
          </Menu.Item>
          <Menu.Item
            leftSection={<IconCopy size={16} />}
            disabled={isEmpty}
            onClick={() => void copyText(formatDeckText(deck.list, { printings: false }), 'Liste mit Namen kopiert')}
          >
            Liste nur mit Namen kopieren
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item leftSection={<IconPencil size={16} />} onClick={renameActions.open}>
            Umbenennen
          </Menu.Item>
          <Menu.Item
            leftSection={<IconCopyPlus size={16} />}
            onClick={() => copy.mutate({ name: nameCopy(deck.name) })}
          >
            Deck duplizieren
          </Menu.Item>
          <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => remove.mutate(undefined)}>
            Löschen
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
        maxLength={MAX_DECK_NAME}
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
