import { ActionIcon, Button, Group, Popover, Text, Title } from '@mantine/core'
import { IconChevronDown, IconPencil, IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { CardDetail } from '../../../shared/api.ts'
import { type Entry, UNSORTED } from '../../../shared/collections.ts'
import { useAddEntry, useUpdateEntry } from '../../api/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { collectionName, describeCopy, describeCopyShort, formatCount } from '../../format.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { EntryFields } from './EntryFields.tsx'
import classes from './OwnedCopies.module.css'
import { pickFinish, useAddDefaults } from './useAddDefaults.ts'

type Props = { card: CardDetail; variant: 'filled' | 'default' }

export function OwnedCopies({ card, variant }: Props) {
  const collections = useQuery(collectionsQuery).data ?? []
  const [defaults, setDefaults] = useAddDefaults()
  const addEntry = useAddEntry(card.name)
  const { finishes } = card
  const finish = pickFinish(finishes, defaults.finish)
  const target = collections.find((collection) => collection.id === defaults.collectionId) ?? collections[0]
  const add = () => addEntry.mutate({ ...defaults, finish, collectionId: target?.id, cardId: card.id })
  useShortcuts({ '+': add })

  const copies = card.entries.reduce((sum, entry) => sum + entry.quantity, 0)
  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {copies === 0 ? 'Noch nicht in deiner Sammlung' : `${formatCount(copies)}× in deiner Sammlung`}
      </Title>
      {card.entries.length > 0 && (
        <ul className={classes.entries}>
          {card.entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} card={card} />
          ))}
        </ul>
      )}
      <Group gap={2} wrap="nowrap">
        <Button
          className={classes.add}
          variant={variant}
          leftSection={<IconPlus size={16} />}
          loading={addEntry.isPending}
          onClick={add}
        >
          {target && target.id !== UNSORTED ? `Zu „${target.name}“ hinzufügen` : 'Zur Sammlung hinzufügen'}
        </Button>
        <Popover width={300} position="bottom-end" trapFocus shadow="md">
          <Popover.Target>
            <Button className={classes.options} variant={variant} aria-label="Ausführung, Sprache und Zustand wählen">
              <IconChevronDown size={16} />
            </Button>
          </Popover.Target>
          <Popover.Dropdown>
            <EntryFields
              values={{ ...defaults, finish, collectionId: target?.id }}
              finishes={finishes}
              onChange={(patch) => setDefaults({ ...defaults, ...patch })}
            />
          </Popover.Dropdown>
        </Popover>
      </Group>
      <Text size="sm" c="dimmed" mt={6}>
        {describeCopy({ ...defaults, finish })}
      </Text>
    </section>
  )
}

function EntryRow({ entry, card }: { entry: Entry; card: CardDetail }) {
  const update = useUpdateEntry()
  const printing = card.printings.find(({ id }) => id === entry.cardId)
  return (
    <li>
      <QuantityStepper
        value={entry.quantity}
        label={card.name}
        onChange={(quantity) => update.mutate({ id: entry.id, quantity })}
      />
      <span className={classes.copy}>
        <span>{collectionName({ id: entry.collectionId, name: entry.collectionName })}</span>
        <span className={classes.quiet}>
          {printing?.setCode.toUpperCase()} #{printing?.collectorNumber}, {describeCopyShort(entry)}
        </span>
      </span>
      <Popover width={300} position="bottom-end" trapFocus shadow="md">
        <Popover.Target>
          <ActionIcon aria-label="Eintrag bearbeiten">
            <IconPencil size={16} />
          </ActionIcon>
        </Popover.Target>
        <Popover.Dropdown>
          <EntryFields
            values={entry}
            finishes={printing?.finishes ?? [entry.finish]}
            onChange={(patch) => update.mutate({ id: entry.id, ...patch })}
          />
        </Popover.Dropdown>
      </Popover>
    </li>
  )
}
