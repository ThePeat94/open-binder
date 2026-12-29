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
import { t } from './messages.ts'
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
    <section aria-label={t.cardDetails}>
      <Group gap={4} mb="sm">
        <Tooltip label={`${t.previousCard} (←)`}>
          <ActionIcon aria-label={t.previousCard} disabled={!onPrevious} onClick={onPrevious}>
            <IconChevronLeft size={20} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={`${t.nextCard} (→)`}>
          <ActionIcon aria-label={t.nextCard} disabled={!onNext} onClick={onNext}>
            <IconChevronRight size={20} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={`${t.close} (Esc)`}>
          <ActionIcon ml="auto" aria-label={t.close} onClick={onClose}>
            <IconX size={20} />
          </ActionIcon>
        </Tooltip>
      </Group>
      {isError ? (
        <Text>{t.unknownCard}</Text>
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
  const stats = card.loyalty ? t.loyalty(card.loyalty) : card.power && `${card.power}/${card.toughness}`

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
          {t.turnOver}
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
        <Price label={t.normal} value={card.eur} />
        <Price label={t.foil} value={card.eurFoil} />
        {card.eurEtched !== null && <Price label={t.etched} value={card.eurEtched} />}
      </dl>
      <CardPriceHistory card={card} />
      <Group gap="xs" mt="xs">
        {card.cardmarketUrl && (
          <Anchor href={card.cardmarketUrl} target="_blank" rel="noreferrer">
            {t.viewOnCardmarket}
          </Anchor>
        )}
        {card.scryfallUrl && (
          <Anchor href={card.scryfallUrl} target="_blank" rel="noreferrer">
            {t.viewOnScryfall}
          </Anchor>
        )}
      </Group>

      <Stack mt="lg" gap="lg">
        <OwnedCopies card={card} variant={deck ? 'default' : 'filled'} />
        {!deck && <DeckCopies card={card} deck={undefined} />}
        <CardTags card={card} />
      </Stack>

      <Title order={3} size="h5" mt="lg" mb="xs">
        {t.printings(card.printings.length)}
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
        {t.legalIn}
      </Title>
      <ul className={classes.formats}>
        {FORMATS.map((format) => {
          const status = card.legalities[format] ?? 'not_legal'
          return (
            <li key={format} data-status={status}>
              {describeLegality(FORMAT_LABEL[format], status)}
            </li>
          )
        })}
      </ul>
      {card.artist && (
        <Text mt="lg" size="sm" c="dimmed">
          {t.artist(card.artist)}
        </Text>
      )}
    </>
  )
}

function describeLegality(format: string, status: string): string {
  if (status === 'banned') return t.banned(format)
  return status === 'restricted' ? t.restricted(format) : format
}

function Price({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="numbers">{formatPrice(value)}</dd>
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
        <span className={`${classes.number} numbers`}>#{printing.collectorNumber}</span>
        <span className="numbers">{formatPrice(printing.eur ?? printing.eurFoil ?? printing.eurEtched)}</span>
      </UnstyledButton>
    </li>
  )
}
