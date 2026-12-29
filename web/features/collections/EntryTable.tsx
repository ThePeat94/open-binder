import { Table, UnstyledButton } from '@mantine/core'
import { type MouseEvent, memo } from 'react'
import type { EntrySort } from '../../../shared/collections.ts'
import { useRemoveCopies, useUpdateEntry } from '../../api/collections.ts'
import { CardName } from '../../components/CardName.tsx'
import columns from '../../components/columns.module.css'
import { Mark } from '../../components/Mark.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { describeCopy, describeCopyShort, formatPrice, fullName } from '../../format.ts'
import { useStable } from '../../useStable.ts'
import { CollectionLabel } from './CollectionLabel.tsx'
import classes from './EntryTable.module.css'
import { GroupLabel } from './GroupLabel.tsx'
import type { EntryGroup, ListedEntry } from './groups.ts'
import { t } from './messages.tsx'
import { keyOf, type Selection } from './useSelection.ts'

/** Of the widest table. */
const COLUMNS = 7

type Props = {
  groups: EntryGroup[]
  sort: EntrySort
  showCollection: boolean
  selectedId: string
  onSelect: (id: string) => void
  selection: Selection
}

export function EntryTable({ groups, sort, showCollection, selectedId, onSelect, selection }: Props) {
  const { copies, toggle, hold } = selection
  const update = useUpdateEntry()
  const remove = useRemoveCopies(() => {})
  const onChange = useStable((entry: ListedEntry, quantity: number) =>
    quantity === 0 ? remove.mutate([entry]) : update.mutate({ id: entry.id, quantity }),
  )
  const onPress = useStable((entry: ListedEntry, event: MouseEvent) =>
    copies ? toggle(keyOf(entry), event.shiftKey) : onSelect(entry.cardId),
  )
  return (
    <div className={columns.table}>
      <Table className={classes.table} verticalSpacing={6} data-marking={copies !== null || undefined} {...hold}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t.quantity}</Table.Th>
            <Table.Th>{t.card}</Table.Th>
            <Table.Th className={columns.wide}>{t.set}</Table.Th>
            <Table.Th className={columns.wider}>{t.finish}</Table.Th>
            {showCollection && <Table.Th className={columns.wider}>{t.collection}</Table.Th>}
            <Table.Th className={columns.wide}>{t.price}</Table.Th>
            <Table.Th>{t.value}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        {groups.map((group) => (
          <Table.Tbody key={group.key}>
            {group.key !== null && (
              <Table.Tr>
                <Table.Th className={classes.group} colSpan={COLUMNS} scope="rowgroup">
                  <GroupLabel sort={sort} group={group} />
                </Table.Th>
              </Table.Tr>
            )}
            {group.entries.map((entry) => (
              <Row
                key={entry.id}
                entry={entry}
                showCollection={showCollection}
                isOpen={entry.cardId === selectedId}
                isMarked={copies?.has(keyOf(entry))}
                onPress={onPress}
                onChange={onChange}
              />
            ))}
          </Table.Tbody>
        ))}
      </Table>
    </div>
  )
}

type RowProps = {
  entry: ListedEntry
  showCollection: boolean
  isOpen: boolean
  /** Undefined when cards cannot be selected at the moment. */
  isMarked: boolean | undefined
  onPress: (entry: ListedEntry, event: MouseEvent) => void
  onChange: (entry: ListedEntry, quantity: number) => void
}

const Row = memo(function Row({ entry, showCollection, isOpen, isMarked, onPress, onChange }: RowProps) {
  const isMarking = isMarked !== undefined
  const press = (event: MouseEvent) => onPress(entry, event)
  const number = `${entry.card.setCode.toUpperCase()} #${entry.card.collectorNumber}`
  const state = isMarking
    ? ({
        role: 'checkbox',
        'aria-checked': isMarked,
        'aria-label': `${entry.quantity}× ${fullName(entry.card)}, ${number}, ${describeCopy(entry)}`,
      } as const)
    : ({ 'aria-current': isOpen ? 'true' : undefined, onClick: press } as const)
  return (
    <Table.Tr
      className={classes.row}
      data-key={keyOf(entry)}
      data-selected={(isOpen && !isMarking) || undefined}
      data-marked={isMarked || undefined}
      onClick={isMarking ? press : undefined}
    >
      <Table.Td className={classes.quantity}>
        <QuantityStepper
          value={entry.quantity}
          label={fullName(entry.card)}
          onChange={(quantity) => onChange(entry, quantity)}
        />
        {isMarking && (
          <span className={classes.mark}>
            <Mark isSet={isMarked} />
            <span className="numbers">{entry.quantity}×</span>
          </span>
        )}
      </Table.Td>
      <Table.Td>
        <UnstyledButton {...state} className={classes.name} data-card={entry.cardId}>
          <CardName card={entry.card} />
        </UnstyledButton>
        <span className={`${columns.narrow} ${classes.details}`}>
          {number}, {describeCopyShort(entry)}
        </span>
        {showCollection && <CollectionLabel entry={entry} className={classes.collection} />}
      </Table.Td>
      <Table.Td className={`${columns.wide} ${classes.quiet} numbers`} title={entry.card.setName}>
        {number}
      </Table.Td>
      <Table.Td className={`${columns.wider} ${classes.quiet}`} title={describeCopy(entry)}>
        {describeCopyShort(entry)}
      </Table.Td>
      {showCollection && (
        <Table.Td className={columns.wider}>
          <CollectionLabel entry={entry} />
        </Table.Td>
      )}
      <Table.Td className={`${columns.wide} ${classes.quiet} numbers`}>{formatPrice(entry.price)}</Table.Td>
      <Table.Td className={`${classes.value} numbers`}>
        {formatPrice(entry.price === null ? null : entry.price * entry.quantity)}
      </Table.Td>
    </Table.Tr>
  )
})
