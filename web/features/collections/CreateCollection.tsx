import { Button, Modal, Stack, TextInput } from '@mantine/core'
import { useState } from 'react'
import { type Collection, MAX_COLLECTION_NAME, suggestColor } from '../../../shared/collections.ts'
import { useCreateCollection } from '../../api/collections.ts'
import { DialogActions } from '../../components/DialogActions.tsx'
import { ColorPicker } from './ColorPicker.tsx'
import { t } from './messages.tsx'

type FormProps = { collections: Collection[]; onCreated: (collection: Collection) => void }

export function CreateCollection({ opened, onClose, ...props }: FormProps & { opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title={t.newCollection}>
      <Form {...props} />
    </Modal>
  )
}

function Form({ collections, onCreated }: FormProps) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(() => suggestColor(collections.map((collection) => collection.color)))
  const create = useCreateCollection(onCreated)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        create.mutate({ name: name.trim(), color })
      }}
    >
      <Stack gap="md">
        <TextInput
          label={t.name}
          placeholder={t.newCollectionExample}
          data-autofocus
          maxLength={MAX_COLLECTION_NAME}
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <ColorPicker value={color} onChange={setColor} />
      </Stack>
      <DialogActions>
        <Button type="submit" disabled={!name.trim()} loading={create.isPending}>
          {t.createCollection}
        </Button>
      </DialogActions>
    </form>
  )
}
