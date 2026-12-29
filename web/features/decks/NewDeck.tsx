import { Button, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { type ReactNode, useState } from 'react'
import type { Format } from '../../../shared/api.ts'
import { type Deck, MAX_DECK_NAME } from '../../../shared/decks.ts'
import { useCreateDeck } from '../../api/decks.ts'
import { FormatSelect } from './FormatSelect.tsx'
import { t } from './messages.ts'
import classes from './NewDeck.module.css'

type Props = {
  label: string
  variant: 'filled' | 'default'
  onCreated: (deck: Deck) => void
  /** More buttons. */
  children?: ReactNode
}

export function NewDeck({ label, variant, onCreated, children }: Props) {
  const [name, setName] = useState('')
  const [format, setFormat] = useState<Format | null>(null)
  const create = useCreateDeck(onCreated)
  return (
    <form
      className={classes.form}
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim()) create.mutate({ name: name.trim(), format })
      }}
    >
      <TextInput
        aria-label={t.newDeckName}
        placeholder={t.newDeckExample}
        maxLength={MAX_DECK_NAME}
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
      />
      <FormatSelect value={format} onChange={setFormat} />
      <Button
        type="submit"
        variant={variant}
        leftSection={<IconPlus size={16} />}
        disabled={!name.trim()}
        loading={create.isPending}
      >
        {label}
      </Button>
      {children}
    </form>
  )
}
