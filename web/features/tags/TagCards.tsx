import { Button, Checkbox, Modal, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { type Copy, MAX_TAG_NAME } from '../../../shared/collections.ts'
import { countCards } from '../../api/collections.ts'
import { tagsQuery } from '../../api/queries.ts'
import { sharedTagsQuery, useChangeTags } from '../../api/tags.ts'
import { DialogActions } from '../../components/DialogActions.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { formatCards } from '../../format.ts'
import { useIsWide } from '../../useIsWide.ts'
import { isSameName } from './links.ts'
import { t } from './messages.ts'
import classes from './TagCards.module.css'

type FormProps = { copies: Copy[]; onDone: () => void }

/** Adds tags to all of the cards or takes them away. */
export function TagCards({ opened, onClose, ...props }: FormProps & { opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title={t.tagsFor(formatCards(countCards(props.copies)))}>
      <Form {...props} />
    </Modal>
  )
}

function Form({ copies, onDone }: FormProps) {
  const [cardIds] = useState(() => [...new Set(copies.map(({ cardId }) => cardId))])
  const [input, setInput] = useState('')
  const [changed, setChanged] = useState<Record<string, boolean>>({})
  const isWide = useIsWide()
  const tags = useQuery(tagsQuery).data
  const { data: shared, error, refetch } = useQuery(sharedTagsQuery(cardIds))
  const change = useChangeTags(formatCards(countCards(copies)), onDone)
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />
  if (!tags || !shared) return null

  const isOnAll = new Map(shared.map((tag) => [tag.name, tag.isOnAll]))
  const known = [...new Set([...isOnAll.keys(), ...tags.map((tag) => tag.name)])]
  const names = [...Object.keys(changed).filter((name) => !known.includes(name)), ...known]
  const typed = input.trim()
  const shown = names.filter((name) => name.toLowerCase().includes(typed.toLowerCase()))
  const existing = names.find((name) => isSameName(name, typed))
  const withTyped = typed ? { ...changed, [existing ?? typed]: true } : changed
  const addTyped = () => {
    setChanged(withTyped)
    setInput('')
  }
  const changes = Object.entries(withTyped)
    .filter(([name, isSet]) => (isSet ? !isOnAll.get(name) : isOnAll.has(name)))
    .map(([tag, isSet]) => ({ tag, isSet, cardIds }))

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        change.mutate(changes)
      }}
    >
      <TextInput
        label={t.findOrCreate}
        placeholder={t.example}
        data-autofocus={isWide || names.length === 0 || undefined}
        maxLength={MAX_TAG_NAME}
        value={input}
        onChange={(event) => setInput(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || !typed) return
          event.preventDefault()
          addTyped()
        }}
      />
      {typed && !existing && (
        <Button variant="default" mt="sm" leftSection={<IconPlus size={18} />} onClick={addTyped}>
          {t.createTag(typed)}
        </Button>
      )}
      <ul className={classes.list}>
        {shown.map((name) => (
          <li key={name}>
            <Checkbox
              classNames={{ body: classes.row, labelWrapper: classes.label, label: classes.name }}
              label={name}
              checked={changed[name] ?? isOnAll.get(name) ?? false}
              indeterminate={changed[name] === undefined && isOnAll.get(name) === false}
              onChange={(event) => setChanged({ ...changed, [name]: event.currentTarget.checked })}
            />
          </li>
        ))}
      </ul>
      <DialogActions>
        <Button type="submit" disabled={changes.length === 0} loading={change.isPending}>
          {t.save}
        </Button>
      </DialogActions>
    </form>
  )
}
