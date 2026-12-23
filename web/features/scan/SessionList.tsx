import { ActionIcon, Button, Text, Title, UnstyledButton } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { describeCopyShort, formatCards, formatPrice } from '../../format.ts'
import classes from './SessionList.module.css'
import { type SessionRow, totalsOf } from './session.ts'

type Props = {
  rows: SessionRow[]
  selectedId: string
  onOpen: (cardId: string) => void
  onChange: (row: SessionRow, quantity: number) => void
  onClear: () => void
  /** For a list that can be closed. */
  onClose?: () => void
}

export function SessionList({ rows, selectedId, onOpen, onChange, onClear, onClose }: Props) {
  const { cards, value } = totalsOf(rows)
  return (
    <section className={classes.session} aria-label="Gescannte Karten">
      <div className={classes.head}>
        <Title order={2} size="h5">
          {formatCards(cards)}, {formatPrice(value)}
        </Title>
        {rows.length > 0 && (
          <Button h={40} variant="subtle" onClick={onClear}>
            Liste leeren
          </Button>
        )}
        {onClose && (
          <ActionIcon size={40} aria-label="Liste schließen" onClick={onClose}>
            <IconX size={20} />
          </ActionIcon>
        )}
      </div>
      {rows.length === 0 && <Text c="dimmed">Hier stehen die Karten, die du gescannt hast.</Text>}
      <ul className={classes.rows}>
        {rows.map((row) => (
          <li key={Object.values(row.copy).join()} data-selected={row.card.id === selectedId || undefined}>
            <QuantityStepper
              value={row.quantity}
              label={row.card.name}
              onChange={(quantity) => onChange(row, quantity)}
            />
            <UnstyledButton className={classes.card} data-card={row.card.id} onClick={() => onOpen(row.card.id)}>
              <span className={classes.name}>{row.card.name}</span>
              <span className={classes.details}>
                {row.card.setCode.toUpperCase()} #{row.card.collectorNumber}, {describeCopyShort(row.copy)},{' '}
                {row.collectionName}
              </span>
            </UnstyledButton>
            <span className={`${classes.price} mono`}>{formatPrice(row.price)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
