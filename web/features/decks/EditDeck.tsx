import { Button, Input, Modal, SegmentedControl, Stack, TagsInput, Textarea, TextInput } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { MAX_NOTE } from '../../../shared/collections.ts'
import { type Deck, type DeckDetail, MAX_DECK_NAME, MAX_LABEL, MAX_LABELS } from '../../../shared/decks.ts'
import { deckQuery, decksQuery, useUpdateDeck } from '../../api/decks.ts'
import { CoverPicker } from '../../components/CoverPicker.tsx'
import { DialogActions } from '../../components/DialogActions.tsx'
import { useIsWide } from '../../useIsWide.ts'
import { FormatSelect } from './FormatSelect.tsx'
import { labelsOf } from './findDecks.ts'
import { t } from './messages.ts'

export function EditDeck({ deck, opened, onClose }: { deck: Deck; opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title={t.editDeck} size="lg" fullScreen={!useIsWide()}>
      <Form deck={deck} onDone={onClose} />
    </Modal>
  )
}

function Form({ deck, onDone }: { deck: Deck; onDone: () => void }) {
  const [{ name, format, built, labels, note, coverCardId }, setFields] = useState(deck)
  const change = (patch: Partial<Deck>) => setFields((fields) => ({ ...fields, ...patch }))
  const { data: decks = [] } = useQuery(decksQuery)
  const { data: detail } = useQuery(deckQuery(deck.id))
  const update = useUpdateDeck(deck.id, onDone)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        update.mutate({ name: name.trim(), format, built, labels, note: note.trim(), coverCardId })
      }}
    >
      <Stack gap="md">
        <TextInput
          label={t.name}
          data-autofocus
          maxLength={MAX_DECK_NAME}
          value={name}
          onChange={(event) => change({ name: event.currentTarget.value })}
        />
        <FormatSelect label={t.format} value={format} onChange={(next) => change({ format: next })} />
        <Input.Wrapper label={t.status} labelElement="div" description={t.statusHint}>
          <SegmentedControl
            fullWidth
            mt={6}
            aria-label={t.status}
            value={built ? 'built' : 'idea'}
            onChange={(value) => change({ built: value === 'built' })}
            data={[
              { value: 'idea', label: t.idea },
              { value: 'built', label: t.built },
            ]}
          />
        </Input.Wrapper>
        <TagsInput
          label={t.labels}
          placeholder={labels.length ? undefined : t.labelsExample}
          data={labelsOf(decks)}
          maxTags={MAX_LABELS}
          maxLength={MAX_LABEL}
          value={labels}
          onChange={(next) => change({ labels: next })}
        />
        <Textarea
          label={t.note}
          autosize
          minRows={2}
          maxRows={8}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(event) => change({ note: event.currentTarget.value })}
        />
        {detail && detail.list.length > 0 && (
          <CoverPicker
            cards={printingsIn(detail)}
            value={coverCardId}
            onChange={(next) => change({ coverCardId: next })}
            automatic={t.automaticCover}
          />
        )}
      </Stack>
      <DialogActions>
        <Button type="submit" disabled={!name.trim()} loading={update.isPending}>
          {t.save}
        </Button>
      </DialogActions>
    </form>
  )
}

/** The chosen one is first, even when it has left the deck, and basic lands are last. */
function printingsIn({ list, cover, coverCardId }: DeckDetail) {
  const isBasic = (typeLine: string) => Number(typeLine.startsWith('Basic'))
  const cards = list.map(({ card }) => card).sort((a, b) => isBasic(a.typeLine) - isBasic(b.typeLine))
  const chosen = cover && coverCardId ? [{ ...cover, id: coverCardId }] : []
  return [...new Map([...chosen, ...cards].map((card) => [card.id, card])).values()]
}
