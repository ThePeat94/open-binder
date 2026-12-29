import { ActionIcon, Button, Text, Title, UnstyledButton } from '@mantine/core'
import { IconFolderPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { describeCopyShort, formatCards, formatPrice, fullName } from '../../format.ts'
import { AddToCollection } from '../collections/AddToCollection.tsx'
import { useAddTarget } from '../collections/useAddTarget.ts'
import { t } from './messages.ts'
import { PrintingChoice } from './PrintingChoice.tsx'
import classes from './SessionList.module.css'
import { isPrintingOpen, priceOf, type ScannedCard, type SessionRow, totalsOf } from './session.ts'

type Props = {
  rows: SessionRow[]
  selectedId: string
  onOpen: (cardId: string) => void
  onChange: (row: SessionRow, quantity: number) => void
  onChoosePrinting: (row: SessionRow, printing: ScannedCard, quantity: number) => void
  onAddTo: (collection: Collection) => void
  isAdding: boolean
  onDiscard: () => void
  /** For a list that can be closed. */
  onClose?: () => void
}

export function SessionList(props: Props) {
  const { rows, selectedId, onOpen, onChange, onChoosePrinting, onAddTo, isAdding, onDiscard, onClose } = props
  const { cards, value } = totalsOf(rows)
  const target = useAddTarget()
  const [openRow, setOpenRow] = useState<number | null>(null)
  return (
    <section className={classes.session} aria-label={t.scannedCards}>
      <div className={classes.head}>
        <Title order={2} size="h5">
          {formatCards(cards)}, {formatPrice(value)}
        </Title>
        {rows.length > 0 && (
          <Button h={40} variant="subtle" onClick={onDiscard}>
            {t.discardAll}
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
          <Text c="dimmed" size="sm">
            {t.notAddedYet}
          </Text>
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
          <li key={row.id} data-selected={row.card.id === selectedId || undefined}>
            <span className={classes.thumb}>
              <CardThumb src={row.card.thumb} />
            </span>
            <UnstyledButton className={classes.card} data-card={row.card.id} onClick={() => onOpen(row.card.id)}>
              <span className={classes.name}>
                <CardName card={row.card} />
              </span>
              <span className={classes.details}>
                {isPrintingOpen(row)
                  ? t.readingNumber
                  : `${row.card.setCode.toUpperCase()} #${row.card.collectorNumber}, ${describeCopyShort(row)}`}
              </span>
            </UnstyledButton>
            <span className={classes.copies}>
              <QuantityStepper
                value={row.quantity}
                label={fullName(row.card)}
                onChange={(quantity) => onChange(row, quantity)}
              />
            </span>
            {row.isCertain || row.isReading ? (
              <span className={`${classes.price} numbers`}>{isPrintingOpen(row) ? '' : formatPrice(priceOf(row))}</span>
            ) : (
              <UnstyledButton
                className={classes.price}
                aria-expanded={openRow === row.id}
                aria-label={t.checkPrinting(fullName(row.card))}
                onClick={() => setOpenRow(openRow === row.id ? null : row.id)}
              >
                <span className="numbers">{formatPrice(priceOf(row))}</span>
                <span className={classes.guess}>{t.isItThisPrinting}</span>
              </UnstyledButton>
            )}
            {!row.isCertain && openRow === row.id && (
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
