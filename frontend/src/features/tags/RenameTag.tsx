import { Button, Modal, Text, TextInput } from '@mantine/core'
import { useState } from 'react'
import { useRenameTag } from '../../api/tags.ts'
import { DialogActions } from '../../components/DialogActions.tsx'
import { isSameName } from '../../isSameName.ts'
import { MAX_TAG_NAME, type Tag } from '../../shared/collections.ts'
import { t } from './messages.ts'

type FormProps = { tag: Tag; tags: Tag[]; onClose: () => void }

export function RenameTag({ opened, ...props }: FormProps & { opened: boolean }) {
  return (
    <Modal opened={opened} onClose={props.onClose} title={t.renameTag}>
      <Form {...props} />
    </Modal>
  )
}

function Form({ tag, tags, onClose }: FormProps) {
  const [input, setInput] = useState(tag.name)
  const rename = useRenameTag(tag.name, onClose)
  const name = input.trim()
  const other = tags.find((candidate) => candidate !== tag && isSameName(candidate.name, name))
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        rename.mutate(other?.name ?? name)
      }}
    >
      <TextInput
        label={t.name}
        data-autofocus
        maxLength={MAX_TAG_NAME}
        value={input}
        onChange={(event) => setInput(event.currentTarget.value)}
      />
      <Text aria-live="polite" size="sm" mt="xs">
        {other && t.joins(other.name)}
      </Text>
      <DialogActions>
        <Button type="submit" disabled={!name || name === tag.name} loading={rename.isPending}>
          {other ? t.join : t.save}
        </Button>
      </DialogActions>
    </form>
  )
}
