import { Button, Checkbox, Group, Modal, Stack, Textarea, TextInput } from '@mantine/core'
import { useNavigate } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import type { Format } from '../../../shared/api.ts'
import { type Deck, MAX_DECK_NAME } from '../../../shared/decks.ts'
import { parseDeckText } from '../../../shared/deckText.ts'
import { useCreateDeck, useImportDeckText } from '../../api/decks.ts'
import { useIsWide } from '../../useIsWide.ts'
import { FormatSelect } from './FormatSelect.tsx'
import { ImportProblems } from './ImportProblems.tsx'
import { t } from './messages.ts'

type Props = { opened: boolean; onClose: () => void }

export function NewDeckFromListModal(props: Props) {
  return (
    <ListModal {...props} title={t.deckFromList}>
      <NewDeckForm />
    </ListModal>
  )
}

export function ImportListModal({ deck, ...props }: Props & { deck: Deck }) {
  return (
    <ListModal {...props} title={t.pasteInto(deck.name)}>
      <ImportForm deck={deck} onDone={props.onClose} />
    </ListModal>
  )
}

function ListModal(props: Props & { title: string; children: ReactNode }) {
  return <Modal {...props} size="lg" fullScreen={!useIsWide()} />
}

function NewDeckForm() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [format, setFormat] = useState<Format | null>(null)
  const suggestedName = parseDeckText(text).name?.slice(0, MAX_DECK_NAME) || t.newDeck
  const openDeck = (id: number) => void navigate({ to: '/decks/$deckId', params: { deckId: String(id) } })
  const create = useCreateDeck(({ id, problems }) => problems.length === 0 && openDeck(id))

  if (create.data?.problems.length) {
    const { id } = create.data
    return <ImportProblems deckId={id} result={create.data} doneLabel={t.openDeck} onDone={() => openDeck(id)} />
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        create.mutate({ text, format, name: name.trim() || suggestedName })
      }}
    >
      <Stack gap="sm">
        <ListField value={text} onChange={setText} />
        <Group grow align="end">
          <TextInput
            label={t.name}
            placeholder={suggestedName}
            maxLength={MAX_DECK_NAME}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
          <FormatSelect label={t.format} value={format} onChange={setFormat} />
        </Group>
        <Button type="submit" ml="auto" mt="xs" disabled={!text.trim()} loading={create.isPending}>
          {t.createDeck}
        </Button>
      </Stack>
    </form>
  )
}

function ImportForm({ deck, onDone }: { deck: Deck; onDone: () => void }) {
  const [text, setText] = useState('')
  const [replace, setReplace] = useState(false)
  const addList = useImportDeckText(deck.id, ({ problems }) => problems.length === 0 && onDone())

  if (addList.data?.problems.length) {
    return <ImportProblems deckId={deck.id} result={addList.data} doneLabel={t.done} onDone={onDone} />
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        addList.mutate({ text, replace })
      }}
    >
      <Stack gap="sm">
        <ListField value={text} onChange={setText} />
        <Checkbox
          label={t.replaceExisting}
          checked={replace}
          onChange={(event) => setReplace(event.currentTarget.checked)}
        />
        <Button type="submit" ml="auto" mt="xs" disabled={!text.trim()} loading={addList.isPending}>
          {replace ? t.replaceCards : t.addCards}
        </Button>
      </Stack>
    </form>
  )
}

function ListField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Textarea
      label={t.list}
      description={t.listHint}
      placeholder={'4 Lightning Bolt\n20 Mountain\n\nSideboard\n2 Smash to Smithereens'}
      data-autofocus
      autosize
      minRows={10}
      maxRows={18}
      spellCheck={false}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  )
}
