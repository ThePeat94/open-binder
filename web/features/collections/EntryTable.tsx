import { Table, UnstyledButton } from '@mantine/core'
import type { EntryPage } from '../../../shared/collections.ts'
import { useUpdateEntry } from '../../api/collections.ts'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { collectionName, describeCopy, describeCopyShort, formatPrice } from '../../format.ts'
import classes from './EntryTable.module.css'
import { t } from './messages.tsx'

type Props = {
  entries: EntryPage['entries']
  showCollection: boolean
  selectedId: string
  onSelect: (id: string) => void
}

export function EntryTable({ entries, showCollection, selectedId, onSelect }: Props) {
  const update = useUpdateEntry()
  return (
    <Table className={classes.table} verticalSpacing={6}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{t.quantity}</Table.Th>
          <Table.Th>{t.card}</Table.Th>
          <Table.Th visibleFrom="sm">{t.set}</Table.Th>
          <Table.Th visibleFrom="md">{t.finish}</Table.Th>
          {showCollection && <Table.Th visibleFrom="md">{t.collection}</Table.Th>}
          <Table.Th visibleFrom="sm">{t.price}</Table.Th>
          <Table.Th>{t.value}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {entries.map((entry) => (
          <Table.Tr key={entry.id} data-selected={entry.cardId === selectedId || undefined} className={classes.row}>
            <Table.Td className={classes.quantity}>
              <QuantityStepper
                value={entry.quantity}
                label={entry.card.name}
                onChange={(quantity) => update.mutate({ id: entry.id, quantity })}
              />
            </Table.Td>
            <Table.Td>
              <UnstyledButton
                className={classes.name}
                data-card={entry.cardId}
                aria-current={entry.cardId === selectedId ? 'true' : undefined}
                onClick={() => onSelect(entry.cardId)}
              >
                {entry.card.name}
              </UnstyledButton>
              <span className={classes.details}>
                {entry.card.setCode.toUpperCase()} #{entry.card.collectorNumber}, {describeCopyShort(entry)}
              </span>
            </Table.Td>
            <Table.Td visibleFrom="sm" className={`${classes.quiet} mono`} title={entry.card.setName}>
              {entry.card.setCode.toUpperCase()} #{entry.card.collectorNumber}
            </Table.Td>
            <Table.Td visibleFrom="md" className={classes.quiet} title={describeCopy(entry)}>
              {describeCopyShort(entry)}
            </Table.Td>
            {showCollection && (
              <Table.Td visibleFrom="md" className={classes.quiet}>
                {collectionName({ id: entry.collectionId, name: entry.collectionName })}
              </Table.Td>
            )}
            <Table.Td visibleFrom="sm" className={`${classes.quiet} mono`}>
              {formatPrice(entry.price)}
            </Table.Td>
            <Table.Td className={`${classes.value} mono`}>
              {formatPrice(entry.price === null ? null : entry.price * entry.quantity)}
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}
