import { ActionIcon, Popover, Stack } from '@mantine/core'
import { IconPencil } from '@tabler/icons-react'
import { useState } from 'react'
import type { Entry, Finish } from '../../../shared/collections.ts'
import { useUpdateEntry } from '../../api/collections.ts'
import { HowMany } from '../../components/HowMany.tsx'
import { EntryFields } from './EntryFields.tsx'
import { t } from './messages.ts'

/** Changes where copies are and what kind they are, all of them or some. */
export function EditCopies({ entry, finishes }: { entry: Entry; finishes: Finish[] }) {
  const { id, quantity, finish } = entry
  const update = useUpdateEntry()
  const [isOpen, setOpen] = useState(false)
  const [part, setPart] = useState<number>()
  const copies = part ?? quantity
  return (
    <Popover opened={isOpen} onChange={setOpen} width={300} position="bottom-end" trapFocus shadow="md">
      <Popover.Target>
        <ActionIcon
          aria-label={t.editEntry}
          onClick={() => {
            setPart(undefined)
            setOpen(!isOpen)
          }}
        >
          <IconPencil size={16} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          {quantity > 1 && <HowMany label={t.howManyToChange} value={copies} max={quantity} onChange={setPart} />}
          <EntryFields
            values={entry}
            finishes={[...new Set([...finishes, finish])]}
            onChange={(patch) => {
              const isPart = copies < quantity
              update.mutate({ id, ...patch, ...(isPart && { copies }) })
              setPart(undefined)
              if (isPart) setOpen(false)
            }}
          />
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}
