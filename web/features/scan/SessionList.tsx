import { ActionIcon, Button, Text, Title, UnstyledButton } from '@mantine/core'
import { IconFolderPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { describeCopyShort, formatCards, formatPrice } from '../../format.ts'
import { AddToCollection } from '../collections/AddToCollection.tsx'
import { useAddTarget } from '../collections/useAddTarget.ts'
import { t } from './messages.ts'
import { PrintingChoice } from './PrintingChoice.tsx'
import classes from './SessionList.module.css'
import { type ScannedCard, type SessionRow, totalsOf } from './session.ts'

type Props = {
  rows: SessionRow[]
  selectedId: string
  onOpen: (cardId: string) => void
  onChange: (row: SessionRow, quantity: number) => void
  onChoosePrinting: (row: SessionRow, printing: ScannedCard, quantity: number) => void
  onAddTo: (collection: Collection) => void
  isAdding: boolean
  onClear: () => void
  /** For a list that can be closed. */
  onClose?: () => void
}

const keyOf = ({ copy }: SessionRow) => Object.values(copy).join()

export function SessionList(props: Props) {
  const { rows, selectedId, onOpen, onChange, onChoosePrinting, onAddTo, isAdding, onClear, onClose } = props
  const { cards, value } = totalsOf(rows)
  const target = useAddTarget()
  const [openRow, setOpenRow] = useState<string | null>(null)
  return (
    <section className={classes.session} aria-label={t.scannedCards}>
      <div className={classes.head}>
        <Title order={2} size="h5">
          {formatCards(cards)}, {formatPrice(value)}
        </Title>
        {rows.length > 0 && (
          <Button h={40} variant="subtle" onClick={onClear}>
            {t.clearList}
          </Button>
        )}
        {onClose && (
          <ActionIcon size={40} aria-label={t.closeList} onClick={onClose}>
            <IconX size={20} />
          </ActionIcon>
        )}
      </div>
      {rows.length > 0 && (
        <div className={classes.add}>
          {target && (
            <Button
              classNames={{ root: classes.addTo, label: classes.target }}
              leftSection={<IconFolderPlus size={18} />}
              loading={isAdding}
              onClick={() => onAddTo(target)}
            >
              {t.addTo(target.name)}
            </Button>
          )}
          <AddToCollection
            variant={target ? 'subtle' : 'filled'}
            except={target}
            cards={cards}
            loading={isAdding}
            onChoose={onAddTo}
          >
            {target ? t.addToOther : t.addToCollection}
          </AddToCollection>
        </div>
      )}
      {rows.length === 0 && <Text c="dimmed">{target ? t.emptyListFor(target.name) : t.emptyList}</Text>}
      <ul className={classes.rows}>
        {rows.map((row) => (
          <li key={keyOf(row)} data-selected={row.card.id === selectedId || undefined}>
            <QuantityStepper
              value={row.quantity}
              label={row.card.name}
              onChange={(quantity) => onChange(row, quantity)}
            />
            <UnstyledButton className={classes.card} data-card={row.card.id} onClick={() => onOpen(row.card.id)}>
              <span className={classes.name}>{row.card.name}</span>
              <span className={classes.details}>
                {row.card.setCode.toUpperCase()} #{row.card.collectorNumber}, {describeCopyShort(row.copy)}
              </span>
            </UnstyledButton>
            {row.isCertain || row.printings.length < 2 ? (
              <span className={`${classes.price} numbers`}>{formatPrice(row.price)}</span>
            ) : (
              <UnstyledButton
                className={classes.price}
                aria-expanded={openRow === keyOf(row)}
                aria-label={t.checkPrinting(row.card.name)}
                onClick={() => setOpenRow(openRow === keyOf(row) ? null : keyOf(row))}
              >
                <span className="numbers">{formatPrice(row.price)}</span>
                <span className={classes.guess}>{t.isItThisPrinting}</span>
              </UnstyledButton>
            )}
            {!row.isCertain && openRow === keyOf(row) && (
              <div className={classes.printings}>
                <PrintingChoice row={row} onChoose={(printing) => onChoosePrinting(row, printing, row.quantity)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
