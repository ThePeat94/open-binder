import {
  ActionIcon,
  Anchor,
  Box,
  Button,
  Group,
  Skeleton,
  Stack,
  Text,
  Title,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import { IconChevronLeft, IconChevronRight, IconRefresh, IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { type CardDetail, FORMATS, type Printing } from '../../../shared/api.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { cardQuery } from '../../api/queries.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { ManaText } from '../../components/Mana.tsx'
import { FORMAT_LABEL, formatPrice, RARITY_LABEL } from '../../format.ts'
import { CardPriceHistory } from '../prices/CardPriceHistory.tsx'
import classes from './CardPanel.module.css'
import { CardTags } from './CardTags.tsx'
import { DeckCopies } from './DeckCopies.tsx'
import { OwnedCopies } from './OwnedCopies.tsx'

type Props = {
  id: string
  /** The deck whose page is open. */
  deck: DeckDetail | undefined
  onClose: () => void
  onSelect: (id: string) => void
  onPrevious?: () => void
  onNext?: () => void
}

export function CardPanel({ id, deck, onClose, onSelect, onPrevious, onNext }: Props) {
  const { data: card, isError } = useQuery(cardQuery(id))

  return (
    <section aria-label="Kartendetails">
      <Group gap={4} mb="sm">
        <Tooltip label="Vorherige Karte (←)">
          <ActionIcon aria-label="Vorherige Karte" disabled={!onPrevious} onClick={onPrevious}>
            <IconChevronLeft size={20} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Nächste Karte (→)">
          <ActionIcon aria-label="Nächste Karte" disabled={!onNext} onClick={onNext}>
            <IconChevronRight size={20} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Schließen (Esc)">
          <ActionIcon ml="auto" aria-label="Schließen" onClick={onClose}>
            <IconX size={20} />
          </ActionIcon>
        </Tooltip>
      </Group>
      {isError ? (
        <Text>Diese Karte ist nicht in der Datenbank.</Text>
      ) : card ? (
        <Details key={card.id} card={card} deck={deck} onSelect={onSelect} />
      ) : (
        <Skeleton height={420} />
      )}
    </section>
  )
}

type DetailsProps = Pick<Props, 'deck' | 'onSelect'> & { card: CardDetail }

function Details({ card, deck, onSelect }: DetailsProps) {
  const [side, setSide] = useState(0)
  const stats = card.loyalty ? `Loyalität ${card.loyalty}` : card.power && `${card.power}/${card.toughness}`

  return (
    <>
      <div className={classes.image}>
        <CardImage src={card.images[side]} card={card} />
      </div>
      {card.images.length > 1 && (
        <Button
          fullWidth
          mt="xs"
          variant="default"
          leftSection={<IconRefresh size={16} />}
          onClick={() => setSide(1 - side)}
        >
          Karte umdrehen
        </Button>
      )}

      <Title order={2} size="h3" mt="md">
        {card.name}
      </Title>
      <Text>
        <ManaText text={card.manaCost} />
      </Text>
      <Text mt={4} c="dimmed">
        {card.typeLine}
      </Text>
      <Text mt="xs" className={classes.rules}>
        <ManaText text={card.oracleText} />
      </Text>
      {stats && (
        <Text mt="xs" fw={700}>
          {stats}
        </Text>
      )}

      {deck && (
        <Box mt="lg">
          <DeckCopies card={card} deck={deck} />
        </Box>
      )}

      <dl className={classes.prices}>
        <Price label="Normal" value={card.eur} />
        <Price label="Foil" value={card.eurFoil} />
        {card.eurEtched !== null && <Price label="Etched" value={card.eurEtched} />}
      </dl>
      <CardPriceHistory card={card} />
      <Group gap="xs" mt="xs">
        {card.cardmarketUrl && (
          <Anchor href={card.cardmarketUrl} target="_blank" rel="noreferrer">
            Bei Cardmarket ansehen
          </Anchor>
        )}
        {card.scryfallUrl && (
          <Anchor href={card.scryfallUrl} target="_blank" rel="noreferrer">
            Bei Scryfall ansehen
          </Anchor>
        )}
      </Group>

      <Stack mt="lg" gap="lg">
        <OwnedCopies card={card} variant={deck ? 'default' : 'filled'} />
        {!deck && <DeckCopies card={card} deck={undefined} />}
        <CardTags card={card} />
      </Stack>

      <Title order={3} size="h5" mt="lg" mb="xs">
        {card.printings.length === 1 ? '1 Druck' : `${card.printings.length} Drucke`}
      </Title>
      <ul className={classes.printings}>
        {card.printings.map((printing) => (
          <PrintingRow
            key={printing.id}
            printing={printing}
            active={printing.id === card.id}
            onSelect={() => onSelect(printing.id)}
          />
        ))}
      </ul>

      <Title order={3} size="h5" mt="lg" mb="xs">
        Spielbar in
      </Title>
      <ul className={classes.formats}>
        {FORMATS.map((format) => {
          const status = card.legalities[format] ?? 'not_legal'
          return (
            <li key={format} data-status={status}>
              {FORMAT_LABEL[format]}
              {status === 'banned' && ' (gebannt)'}
              {status === 'restricted' && ' (max. 1)'}
            </li>
          )
        })}
      </ul>
      {card.artist && (
        <Text mt="lg" size="sm" c="dimmed">
          Illustration: {card.artist}
        </Text>
      )}
    </>
  )
}

function Price({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="mono">{formatPrice(value)}</dd>
    </div>
  )
}

function PrintingRow({ printing, active, onSelect }: { printing: Printing; active: boolean; onSelect: () => void }) {
  return (
    <li>
      <UnstyledButton className={classes.printing} aria-current={active ? 'true' : undefined} onClick={onSelect}>
        <span
          className={classes.rarity}
          style={{ background: `var(--rarity-${printing.rarity})` }}
          title={RARITY_LABEL[printing.rarity]}
        />
        <span className={classes.set}>{printing.setName}</span>
        {printing.owned > 0 && <span className={classes.owned}>{printing.owned}×</span>}
        <span className={`${classes.number} mono`}>#{printing.collectorNumber}</span>
        <span className="mono">{formatPrice(printing.eur ?? printing.eurFoil ?? printing.eurEtched)}</span>
      </UnstyledButton>
    </li>
  )
}
