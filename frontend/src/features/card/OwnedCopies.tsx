import { ActionIcon, Text, Title, Tooltip } from '@mantine/core'
import { IconFolderShare } from '@tabler/icons-react'
import { useContext, useId, useState } from 'react'
import { useMoveCopies, useSetQuantity } from '../../api/entries.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { collectionName, describeCopy, describeCopyShort, formatCount, fullName, printingCode } from '../../format.ts'
import type { CardDetail } from '../../shared/api.ts'
import { type CollectionColor, type Entry, UNSORTED } from '../../shared/collections.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { EntryPlace } from '../binder/EntryPlace.tsx'
import { MoveCopies } from '../collections/MoveCopies.tsx'
import { HereContext } from './AddHere.tsx'
import { AddOptions } from './AddOptions.tsx'
import { EditCopies } from './EditCopies.tsx'
import entryList from './entryList.module.css'
import { t } from './messages.ts'
import classes from './OwnedCopies.module.css'
import { MoreButton, SplitButton } from './SplitButton.tsx'
import { splitEntries } from './splitEntries.ts'
import { useAddCard } from './useAddCard.ts'
import { pickFinish } from './useAddDefaults.ts'

type Props = { card: CardDetail; variant: 'filled' | 'default' }

export function OwnedCopies({ card, variant }: Props) {
  const { collections, target, defaults, add } = useAddCard()
  useShortcuts({ '+': () => add(card) })
  const here = useContext(HereContext)
  const othersId = useId()
  const { thisPrinting, otherPrintings } = splitEntries(card.entries, card.id, here?.collectionId)
  const copies = card.entries.reduce((sum, entry) => sum + entry.quantity, 0)
  const toRow = (entry: Entry) => {
    const collection = collections.find(({ id }) => id === entry.collectionId)
    return (
      <EntryRow
        key={entry.id}
        entry={entry}
        card={card}
        color={collection?.color ?? 'gray'}
        hasPlace={!!collection?.binderSheets}
      />
    )
  }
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
      {thisPrinting.length > 0 && (
        <ul className={entryList.entries} aria-label={t.thisPrinting}>
          {thisPrinting.map(toRow)}
        </ul>
      )}
      {otherPrintings.length > 0 && (
        <>
          <Title order={4} size="sm" mt="xs" id={othersId}>
            {t.otherPrintings}
          </Title>
          <ul className={entryList.entries} aria-labelledby={othersId}>
            {otherPrintings.map(toRow)}
          </ul>
        </>
      )}
    </section>
  )
}

type RowProps = { entry: Entry; card: CardDetail; color: CollectionColor; hasPlace: boolean }

function EntryRow({ entry, card, color, hasPlace }: RowProps) {
  const setQuantity = useSetQuantity()
  const move = useMoveCopies()
  const [isMoving, setMoving] = useState(false)
  const printing = card.printings.find(({ id }) => id === entry.cardId)
  return (
    <li className={classes.entry}>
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
      <Tooltip label={t.moveEntry}>
        <ActionIcon mr={-8} aria-label={t.moveEntry} onClick={() => setMoving(true)}>
          <IconFolderShare size={18} />
        </ActionIcon>
      </Tooltip>
      <EditCopies entry={entry} finishes={printing?.finishes ?? []} />
      {hasPlace && <EntryPlace entry={entry} />}
      <MoveCopies
        opened={isMoving}
        onClose={() => setMoving(false)}
        copies={[entry]}
        onMove={(to, copies) => move.mutate({ to, copies })}
      />
    </li>
  )
}
