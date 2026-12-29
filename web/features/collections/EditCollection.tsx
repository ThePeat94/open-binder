import { Button, Modal, Stack, Switch, Textarea, TextInput } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { type Collection, MAX_COLLECTION_NAME, MAX_NOTE } from '../../../shared/collections.ts'
import { useUpdateCollection } from '../../api/collections.ts'
import { mostValuableQuery } from '../../api/queries.ts'
import { CoverPicker } from '../../components/CoverPicker.tsx'
import { DialogActions } from '../../components/DialogActions.tsx'
import { useIsWide } from '../../useIsWide.ts'
import { ColorPicker } from './ColorPicker.tsx'
import { t } from './messages.tsx'

type Props = { collection: Collection; opened: boolean; onClose: () => void }

export function EditCollection({ collection, opened, onClose }: Props) {
  return (
    <Modal opened={opened} onClose={onClose} title={t.editCollection} fullScreen={!useIsWide()}>
      <Form collection={collection} onDone={onClose} />
    </Modal>
  )
}

function Form({ collection, onDone }: { collection: Collection; onDone: () => void }) {
  const { name, color, note, pinned, coverCardId } = collection
  const [draft, setDraft] = useState({ name, color, note, pinned, coverCardId })
  const change = (patch: Partial<typeof draft>) => setDraft((before) => ({ ...before, ...patch }))
  const update = useUpdateCollection(collection.id, onDone)
  const covers = useCovers(collection)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        update.mutate(draft)
      }}
    >
      <Stack gap="md">
        <TextInput
          label={t.name}
          data-autofocus
          maxLength={MAX_COLLECTION_NAME}
          value={draft.name}
          onChange={(event) => change({ name: event.currentTarget.value })}
        />
        <ColorPicker value={draft.color} onChange={(color) => change({ color })} />
        {covers.length > 0 && (
          <CoverPicker
            cards={covers}
            value={draft.coverCardId}
            onChange={(coverCardId) => change({ coverCardId })}
            automatic={t.mostValuableCard}
          />
        )}
        <Textarea
          label={t.note}
          placeholder={t.noteExample}
          autosize
          minRows={2}
          maxRows={8}
          maxLength={MAX_NOTE}
          value={draft.note}
          onChange={(event) => change({ note: event.currentTarget.value })}
        />
        <Switch
          label={t.pinned}
          description={t.whatPinningDoes}
          checked={draft.pinned}
          onChange={(event) => change({ pinned: event.currentTarget.checked })}
        />
      </Stack>
      <DialogActions>
        <Button type="submit" disabled={!draft.name.trim()} loading={update.isPending}>
          {t.save}
        </Button>
      </DialogActions>
    </form>
  )
}

/** The most valuable cards, and the chosen one in case it is not one of them. */
function useCovers({ id, cover, coverCardId }: Collection) {
  const cards = useQuery(mostValuableQuery(id)).data?.entries.map(({ card }) => card) ?? []
  const chosen = cover && coverCardId ? [{ ...cover, id: coverCardId }] : []
  return [...new Map([...chosen, ...cards].map((card) => [card.id, card])).values()]
}
