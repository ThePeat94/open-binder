import { ActionIcon, Button, Text, Title, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconFolderPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import type { Collection, Language } from '../../../shared/collections.ts'
import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { CONDITION_CODE, FINISH_SHORT, formatCards, formatPrice, fullName } from '../../format.ts'
import { AddToCollection } from '../collections/AddToCollection.tsx'
import { useAddTarget } from '../collections/useAddTarget.ts'
import { EditRow } from './EditRow.tsx'
import { t } from './messages.ts'
import classes from './SessionList.module.css'
import { isPrintingOpen, type OwnKind, priceOf, type ScannedCard, type SessionRow, totalsOf } from './session.ts'

type Props = {
  rows: SessionRow[]
  selectedId: string
  onOpen: (cardId: string) => void
  onChange: (row: SessionRow, quantity: number) => void
  onChoosePrinting: (row: SessionRow, printing: ScannedCard, quantity: number) => void
  languagesFor: (row: SessionRow) => Language[]
  onChangeKind: (row: SessionRow, change: Partial<OwnKind>, quantity: number) => void
  onAddTo: (collection: Collection) => void
  isAdding: boolean
  onDiscard: () => void
  /** For a list that can be closed. */
  onClose?: () => void
}

export function SessionList(props: Props) {
  const { rows, selectedId, onOpen, onChange, onChoosePrinting, languagesFor, onChangeKind } = props
  const { onAddTo, isAdding, onDiscard, onClose } = props
  const { cards, value } = totalsOf(rows)
  const target = useAddTarget()
  const [openRow, setOpenRow] = useState<number | null>(null)
  const toggle = ({ id }: SessionRow) => setOpenRow(openRow === id ? null : id)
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
                  : `${row.card.setCode.toUpperCase()} #${row.card.collectorNumber}, ${CONDITION_CODE[row.condition]}`}
              </span>
            </UnstyledButton>
            <span className={classes.copies}>
              <QuantityStepper
                value={row.quantity}
                label={fullName(row.card)}
                onChange={(quantity) => onChange(row, quantity)}
              />
              <UnstyledButton
                className={classes.edit}
                aria-expanded={openRow === row.id}
                aria-label={t.change(kindOf(row), fullName(row.card))}
                onClick={() => toggle(row)}
              >
                {kindOf(row)}
                <IconChevronDown size={16} />
              </UnstyledButton>
            </span>
            {row.isCertain || row.isReading ? (
              <span className={`${classes.price} numbers`}>{isPrintingOpen(row) ? '' : formatPrice(priceOf(row))}</span>
            ) : (
              <UnstyledButton
                className={classes.price}
                aria-expanded={openRow === row.id}
                aria-label={t.checkPrinting(fullName(row.card))}
                onClick={() => toggle(row)}
              >
                <span className="numbers">{formatPrice(priceOf(row))}</span>
                <span className={classes.guess}>{t.isItThisPrinting}</span>
              </UnstyledButton>
            )}
            {openRow === row.id && (
              <div className={classes.editor}>
                <EditRow
                  row={row}
                  languages={languagesFor(row)}
                  onChangeKind={(change, quantity) => onChangeKind(row, change, quantity)}
                  onChoosePrinting={(printing, quantity) => {
                    onChoosePrinting(row, printing, quantity)
                    setOpenRow(null)
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const kindOf = ({ finish, language }: SessionRow) => `${FINISH_SHORT[finish]} ${language.toUpperCase()}`
