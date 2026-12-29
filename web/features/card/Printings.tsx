import { Button, TextInput, Title, UnstyledButton } from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import { useState } from 'react'
import type { CardDetail, Printing } from '../../../shared/api.ts'
import { AddButton } from '../../components/AddButton.tsx'
import { formatPrice, RARITY_LABEL } from '../../format.ts'
import { t } from './messages.ts'
import classes from './Printings.module.css'
import { useAddCard } from './useAddCard.ts'

const FEW = 6

/** All printings of a card, to look at one or to add exactly the one in hand. */
export function Printings({ card, onSelect }: { card: CardDetail; onSelect: (id: string) => void }) {
  const { add } = useAddCard()
  const [search, setSearch] = useState('')
  const [showsAll, setShowsAll] = useState(false)
  const { printings } = card
  const found = search ? printings.filter((printing) => matches(printing, search)) : printings
  const shown = showsAll ? found : found.slice(0, FEW)
  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {t.printings(printings.length)}
      </Title>
      {printings.length > FEW && (
        <TextInput
          mb="xs"
          aria-label={t.findPrinting}
          placeholder={t.setOrNumber}
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      )}
      <ul className={classes.printings}>
        {shown.map((printing) => (
          <li key={printing.id} className={classes.row} data-active={printing.id === card.id || undefined}>
            <UnstyledButton
              className={classes.printing}
              aria-current={printing.id === card.id ? 'true' : undefined}
              onClick={() => onSelect(printing.id)}
            >
              <span className={classes.set}>{printing.setName}</span>
              <span className={`${classes.price} numbers`}>
                {formatPrice(printing.eur ?? printing.eurFoil ?? printing.eurEtched)}
              </span>
              <span className={classes.details}>
                {printing.flavorName && `${printing.flavorName}, `}
                {printing.setCode.toUpperCase()} #{printing.collectorNumber},{' '}
                <span style={{ color: `var(--rarity-${printing.rarity})` }}>{RARITY_LABEL[printing.rarity]}</span>
              </span>
              {printing.owned > 0 && <span className={classes.owned}>{printing.owned}×</span>}
            </UnstyledButton>
            <AddButton
              label={t.addPrinting(printing.setName, printing.collectorNumber)}
              onClick={() => add({ ...printing, name: card.name })}
            />
          </li>
        ))}
      </ul>
      {found.length > shown.length && (
        <Button variant="default" fullWidth mt="xs" onClick={() => setShowsAll(true)}>
          {t.showAllPrintings(found.length)}
        </Button>
      )}
    </section>
  )
}

function matches({ flavorName, setName, setCode, collectorNumber }: Printing, search: string): boolean {
  const text = `${flavorName ?? ''} ${setName} ${setCode} #${collectorNumber}`.toLowerCase()
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
