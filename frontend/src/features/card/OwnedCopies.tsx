import { Text, Title } from '@mantine/core'
import { useSetQuantity } from '../../api/entries.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { collectionName, describeCopy, describeCopyShort, formatCount, fullName, printingCode } from '../../format.ts'
import type { CardDetail } from '../../shared/api.ts'
import { type CollectionColor, type Entry, UNSORTED } from '../../shared/collections.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { AddOptions } from './AddOptions.tsx'
import { EditCopies } from './EditCopies.tsx'
import entryList from './entryList.module.css'
import { t } from './messages.ts'
import classes from './OwnedCopies.module.css'
import { MoreButton, SplitButton } from './SplitButton.tsx'
import { useAddCard } from './useAddCard.ts'
import { pickFinish } from './useAddDefaults.ts'

type Props = { card: CardDetail; variant: 'filled' | 'default' }

export function OwnedCopies({ card, variant }: Props) {
  const { collections, target, defaults, add } = useAddCard()
  useShortcuts({ '+': () => add(card) })
  const copies = card.entries.reduce((sum, entry) => sum + entry.quantity, 0)
  return (
    <section>
      <SplitButton
        label={target && target.id !== UNSORTED ? t.addTo(target.name) : t.addToCollection}
        variant={variant}
        iconSize={18}
        onClick={() => add(card)}
      >
        <AddOptions finishes={card.finishes} position="bottom-end">
          {(toggle) => <MoreButton aria-label={t.chooseCopy} variant={variant} iconSize={18} onClick={toggle} />}
        </AddOptions>
      </SplitButton>
      <Text size="sm" c="dimmed" mt={6}>
        {describeCopy({ ...defaults, finish: pickFinish(card.finishes, defaults.finish) })}
      </Text>
      <Title order={3} size="h5" mt="md">
        {copies === 0 ? t.notOwned : t.owned(formatCount(copies))}
      </Title>
      {card.entries.length > 0 && (
        <ul className={entryList.entries}>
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
  const setQuantity = useSetQuantity()
  const printing = card.printings.find(({ id }) => id === entry.cardId)
  return (
    <li>
      <CollectionMark color={color} />
      <span className={classes.copy}>
        <span>{collectionName({ id: entry.collectionId, name: entry.collectionName })}</span>
        <span className={classes.quiet}>
          {printing && `${printingCode(printing)}, `}
          {describeCopyShort(entry)}
        </span>
      </span>
      <QuantityStepper
        value={entry.quantity}
        label={fullName(card)}
        onChange={(quantity) => setQuantity(entry, quantity)}
      />
      <EditCopies entry={entry} finishes={printing?.finishes ?? []} />
    </li>
  )
}
