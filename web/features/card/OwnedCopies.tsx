import { Button, Text, Title } from '@mantine/core'
import { IconChevronDown, IconPlus } from '@tabler/icons-react'
import type { CardDetail } from '../../../shared/api.ts'
import { type CollectionColor, type Entry, UNSORTED } from '../../../shared/collections.ts'
import { useRemoveCopies, useUpdateEntry } from '../../api/collections.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { collectionName, describeCopy, describeCopyShort, formatCount, fullName } from '../../format.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { AddOptions } from './AddOptions.tsx'
import { EditCopies } from './EditCopies.tsx'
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
      <div className={classes.addTo}>
        <Button
          classNames={{ root: classes.add, label: classes.addLabel }}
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
      </div>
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
        label={fullName(card)}
        onChange={(quantity) => (quantity === 0 ? remove.mutate([entry]) : update.mutate({ id: entry.id, quantity }))}
      />
      <EditCopies entry={entry} finishes={printing?.finishes ?? []} />
    </li>
  )
}
