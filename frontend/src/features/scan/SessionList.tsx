import { ActionIcon, Button, Text, Title, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconFolderPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { CONDITION_CODE, FINISH_SHORT, formatCards, formatPrice, fullName, printingCode } from '../../format.ts'
import type { Collection } from '../../shared/collections.ts'
import type { CardPanelControl } from '../card/useCardPanel.tsx'
import { AddToCollection } from '../collections/AddToCollection.tsx'
import { useAddTarget } from '../collections/useAddTarget.ts'
import { EditRow } from './EditRow.tsx'
import { t } from './messages.ts'
import { isPrintingOpen, priceOf, type SessionRow, totalsOf } from './rows.ts'
import classes from './SessionList.module.css'
import { hasStorage } from './session.ts'
import type { ScanResults } from './useScanResults.ts'
import { WaitingPile } from './WaitingPile.tsx'

type Props = {
  results: ScanResults
  cardPanel: CardPanelControl
  /** As soon as a collection is chosen, before the cards are in it. */
  onAdd?: () => void
  /** For a list that can be closed. */
  onClose?: () => void
}

export function SessionList({ results, cardPanel, onAdd, onClose }: Props) {
  const { rows, piles } = results
  const { cards, value } = totalsOf(rows)
  const target = useAddTarget()
  const [openRow, setOpenRow] = useState<number | null>(null)
  const toggle = ({ id }: SessionRow) => setOpenRow(openRow === id ? null : id)
  const addTo = (collection: Collection) => {
    void results.addTo(collection)
    onAdd?.()
  }
  return (
    <section className={classes.session} aria-label={t.scannedCards}>
      <div className={classes.head}>
        <Title order={2} size="h5">
          {formatCards(cards)}, {formatPrice(value)}
        </Title>
        {rows.length > 0 && (
          <Button h={40} variant="subtle" onClick={results.discard}>
            {t.discardAll}
          </Button>
        )}
        {onClose && (
          <ActionIcon size={40} aria-label={t.closeList} onClick={onClose}>
            <IconX size={20} />
          </ActionIcon>
        )}
      </div>
      {piles.map((pile) => (
        <WaitingPile
          key={pile.id}
          pile={pile}
          isSending={results.sending.includes(pile.id)}
          onSend={() => results.send(pile)}
        />
      ))}
      {rows.length > 0 && (
        <div className={classes.add}>
          <Text c="dimmed" size="sm">
            {t.notAddedYet} {!hasStorage() && t.notStored}
          </Text>
          {target && (
            <Button
              classNames={{ root: classes.addTo, label: classes.target }}
              leftSection={<IconFolderPlus size={18} />}
              onClick={() => addTo(target)}
            >
              {t.addTo(target.name)}
            </Button>
          )}
          <AddToCollection variant={target ? 'subtle' : 'filled'} except={target} cards={cards} onChoose={addTo}>
            {target ? t.addToOther : t.addToCollection}
          </AddToCollection>
        </div>
      )}
      {rows.length === 0 && <Text c="dimmed">{target ? t.emptyListFor(target.name) : t.emptyList}</Text>}
      <ul className={classes.rows}>
        {rows.map((row) => (
          <li key={row.id} data-selected={row.card.id === cardPanel.selectedId || undefined}>
            <span className={classes.thumb}>
              <CardThumb src={row.card.thumb} />
            </span>
            <UnstyledButton
              className={classes.card}
              data-card={row.card.id}
              onClick={() => cardPanel.open(row.card.id)}
            >
              <span className={classes.name}>
                <CardName card={row.card} />
              </span>
              <span className={classes.details}>
                {isPrintingOpen(row) ? t.readingNumber : `${printingCode(row.card)}, ${CONDITION_CODE[row.condition]}`}
              </span>
            </UnstyledButton>
            <span className={classes.copies}>
              <QuantityStepper
                value={row.quantity}
                label={fullName(row.card)}
                onChange={(quantity) => results.changeQuantity(row, quantity)}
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
                  languages={results.languagesFor(row)}
                  onChangeKind={(change, quantity) => results.changeCopies(row, change, quantity)}
                  onChoosePrinting={(printing, quantity) => {
                    results.choosePrinting(row, printing, quantity)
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
