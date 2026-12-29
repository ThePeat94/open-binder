import { Table, UnstyledButton, VisuallyHidden } from '@mantine/core'
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import type { CardSummary, Sort } from '../../../shared/api.ts'
import { AddButton } from '../../components/AddButton.tsx'
import { CardName } from '../../components/CardName.tsx'
import columns from '../../components/columns.module.css'
import { ManaText } from '../../components/Mana.tsx'
import { formatPrice, fullName, RARITY_LABEL } from '../../format.ts'
import classes from './CardTable.module.css'
import { t } from './messages.ts'

type Props = {
  cards: CardSummary[]
  selectedId: string
  onSelect: (id: string) => void
  onAdd: (card: CardSummary) => void
  sort: Sort
  desc: boolean
  onSort: (sort: Sort, desc: boolean) => void
}

export function CardTable({ cards, selectedId, onSelect, onAdd, sort, desc, onSort }: Props) {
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
    <div className={columns.table}>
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
            <Table.Th className={columns.widest}>{t.type}</Table.Th>
            <Table.Th className={columns.wide}>{t.set}</Table.Th>
            <Table.Th className={columns.widest}>{t.rarity}</Table.Th>
            <Table.Th className={columns.wide}>{t.quantity}</Table.Th>
            {sortable('price', t.price)}
            <Table.Th>
              <VisuallyHidden>{t.addColumn}</VisuallyHidden>
            </Table.Th>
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
                  <CardName card={card} />
                </UnstyledButton>
                <span className={`${columns.narrow} ${classes.details}`}>
                  {card.setCode.toUpperCase()} #{card.collectorNumber}
                </span>
              </Table.Td>
              <Table.Td>
                <Costs text={card.manaCost} />
              </Table.Td>
              <Table.Td className={`${columns.widest} ${classes.quiet}`}>{card.typeLine}</Table.Td>
              <Table.Td className={`${columns.wide} ${classes.set} numbers`} title={card.setName}>
                {card.setCode.toUpperCase()} #{card.collectorNumber}
              </Table.Td>
              <Table.Td className={columns.widest} style={{ color: `var(--rarity-${card.rarity})` }}>
                {RARITY_LABEL[card.rarity]}
              </Table.Td>
              <Table.Td className={`${columns.wide} ${classes.count} numbers`}>
                {card.owned > 0 && `${card.owned}×`}
              </Table.Td>
              <Table.Td className={`${classes.price} numbers`}>{formatPrice(card.price)}</Table.Td>
              <Table.Td className={classes.add} onClick={(event) => event.stopPropagation()}>
                <AddButton label={t.add(fullName(card))} onClick={() => onAdd(card)} />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </div>
  )
}

/** A card with two faces has two costs, which may stand below each other. */
function Costs({ text }: { text: string }) {
  const [front = '', back] = text.split(' // ')
  return (
    <>
      <span className={classes.cost}>
        <ManaText text={front} />
      </span>
      {back && ' // '}
      {back && (
        <span className={classes.cost}>
          <ManaText text={back} />
        </span>
      )}
    </>
  )
}
