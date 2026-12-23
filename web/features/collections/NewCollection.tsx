import { Button, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { useCreateCollection } from '../../api/collections.ts'
import classes from './NewCollection.module.css'

type Props = { label: string; variant: 'filled' | 'default'; onCreated: (collection: Collection) => void }

export function NewCollection({ label, variant, onCreated }: Props) {
  const [name, setName] = useState('')
  const create = useCreateCollection(onCreated)
  return (
    <form
      className={classes.form}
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
        variant={variant}
        leftSection={<IconPlus size={16} />}
        disabled={!name.trim()}
        loading={create.isPending}
      >
        {label}
      </Button>
    </form>
  )
}
