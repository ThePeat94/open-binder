import { Table, UnstyledButton } from '@mantine/core'
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import type { CardSummary, Sort } from '../../../shared/api.ts'
import { ManaText } from '../../components/Mana.tsx'
import { formatPrice, RARITY_LABEL } from '../../format.ts'
import classes from './CardTable.module.css'
import { t } from './messages.ts'

type Props = {
  cards: CardSummary[]
  selectedId: string
  onSelect: (id: string) => void
  sort: Sort
  desc: boolean
  onSort: (sort: Sort, desc: boolean) => void
}

export function CardTable({ cards, selectedId, onSelect, sort, desc, onSort }: Props) {
  const sortable = (column: Sort, label: string) => {
    const active = sort === column
    const Icon = desc ? IconArrowDown : IconArrowUp
    return (
      <Table.Th aria-sort={active ? (desc ? 'descending' : 'ascending') : undefined}>
        <UnstyledButton className={classes.sort} onClick={() => onSort(column, active && !desc)}>
          {label}
          {active && <Icon size={14} aria-hidden />}
        </UnstyledButton>
      </Table.Th>
    )
  }

  return (
    <Table
      className={classes.table}
      verticalSpacing={6}
      highlightOnHover
      stickyHeader
      stickyHeaderOffset="var(--app-shell-header-height)"
    >
      <Table.Thead className={classes.head}>
        <Table.Tr>
          {sortable('name', t.name)}
          {sortable('cmc', t.cost)}
          <Table.Th visibleFrom="sm">{t.type}</Table.Th>
          <Table.Th visibleFrom="sm">{t.set}</Table.Th>
          <Table.Th visibleFrom="md">{t.rarity}</Table.Th>
          <Table.Th visibleFrom="sm">{t.quantity}</Table.Th>
          {sortable('price', t.price)}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {cards.map((card) => (
          <Table.Tr
            key={card.id}
            className={classes.row}
            data-selected={card.id === selectedId || undefined}
            onClick={() => onSelect(card.id)}
          >
            <Table.Td>
              <UnstyledButton
                className={classes.name}
                data-card={card.id}
                aria-current={card.id === selectedId ? 'true' : undefined}
              >
                {card.name}
              </UnstyledButton>
              <span className={classes.details}>
                {card.setCode.toUpperCase()} #{card.collectorNumber}
              </span>
            </Table.Td>
            <Table.Td className={classes.cost}>
              <ManaText text={card.manaCost} />
            </Table.Td>
            <Table.Td visibleFrom="sm" className={classes.quiet}>
              {card.typeLine}
            </Table.Td>
            <Table.Td visibleFrom="sm" className={`${classes.quiet} mono`} title={card.setName}>
              {card.setCode.toUpperCase()} #{card.collectorNumber}
            </Table.Td>
            <Table.Td visibleFrom="md" style={{ color: `var(--rarity-${card.rarity})` }}>
              {RARITY_LABEL[card.rarity]}
            </Table.Td>
            <Table.Td visibleFrom="sm" className={`${classes.count} mono`}>
              {card.owned > 0 && `${card.owned}×`}
            </Table.Td>
            <Table.Td className={`${classes.price} mono`}>{formatPrice(card.price)}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}
