import { ActionIcon, Button, Group, Popover, Text, Title } from '@mantine/core'
import { IconChevronDown, IconPencil, IconPlus } from '@tabler/icons-react'
import type { CardDetail } from '../../../shared/api.ts'
import { type CollectionColor, type Entry, UNSORTED } from '../../../shared/collections.ts'
import { useRemoveCopies, useUpdateEntry } from '../../api/collections.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { collectionName, describeCopy, describeCopyShort, formatCount } from '../../format.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { AddOptions } from './AddOptions.tsx'
import { EntryFields } from './EntryFields.tsx'
import { t } from './messages.ts'
import classes from './OwnedCopies.module.css'
import { useAddCard } from './useAddCard.ts'
import { pickFinish } from './useAddDefaults.ts'

type Props = { card: CardDetail; variant: 'filled' | 'default' }

export function OwnedCopies({ card, variant }: Props) {
  const { collections, target, defaults, add } = useAddCard()
  useShortcuts({ '+': () => add(card) })
  const copies = card.entries.reduce((sum, entry) => sum + entry.quantity, 0)
  return (
    <section>
      <Group gap={2} wrap="nowrap">
        <Button
          className={classes.add}
          variant={variant}
          leftSection={<IconPlus size={18} />}
          onClick={() => add(card)}
        >
          {target && target.id !== UNSORTED ? t.addTo(target.name) : t.addToCollection}
        </Button>
        <AddOptions finishes={card.finishes} position="bottom-end">
          {(toggle) => (
            <Button className={classes.options} variant={variant} aria-label={t.chooseCopy} onClick={toggle}>
              <IconChevronDown size={18} />
            </Button>
          )}
        </AddOptions>
      </Group>
      <Text size="sm" c="dimmed" mt={6}>
        {describeCopy({ ...defaults, finish: pickFinish(card.finishes, defaults.finish) })}
      </Text>
      <Title order={3} size="h5" mt="md">
        {copies === 0 ? t.notOwned : t.owned(formatCount(copies))}
      </Title>
      {card.entries.length > 0 && (
        <ul className={classes.entries}>
          {card.entries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              card={card}
              color={collections.find(({ id }) => id === entry.collectionId)?.color ?? 'gray'}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

type RowProps = { entry: Entry; card: CardDetail; color: CollectionColor }

function EntryRow({ entry, card, color }: RowProps) {
  const update = useUpdateEntry()
  const remove = useRemoveCopies(() => {})
  const printing = card.printings.find(({ id }) => id === entry.cardId)
  return (
    <li>
      <CollectionMark color={color} />
      <span className={classes.copy}>
        <span>{collectionName({ id: entry.collectionId, name: entry.collectionName })}</span>
        <span className={classes.quiet}>
          {printing?.setCode.toUpperCase()} #{printing?.collectorNumber}, {describeCopyShort(entry)}
        </span>
      </span>
      <QuantityStepper
        value={entry.quantity}
        label={card.name}
        onChange={(quantity) => (quantity === 0 ? remove.mutate([entry]) : update.mutate({ id: entry.id, quantity }))}
      />
      <Popover width={300} position="bottom-end" trapFocus shadow="md">
        <Popover.Target>
          <ActionIcon aria-label={t.editEntry}>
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
