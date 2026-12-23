import { Button, Group, Menu, Select, Title } from '@mantine/core'
import { IconChevronDown, IconPlus, IconReplace } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { CardDetail } from '../../../shared/api.ts'
import { type Deck, type DeckCard, type DeckDetail, SECTIONS, type Section } from '../../../shared/decks.ts'
import { decksQuery, useEditDeck } from '../../api/decks.ts'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { SECTION_LABEL } from '../../format.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { describeEdit } from '../decks/describe.ts'
import classes from './DeckCopies.module.css'
import copyClasses from './OwnedCopies.module.css'

const SECTION_OPTIONS = SECTIONS.map((section) => ({ value: section, label: SECTION_LABEL[section] }))

/** On the page of a deck its copies can be changed and moved. Elsewhere the card goes to the last changed deck. */
export function DeckCopies({ card, deck }: { card: CardDetail; deck: DeckDetail | undefined }) {
  const decks = useQuery(decksQuery).data ?? []
  const target = deck ?? decks[0]
  const entries = deck?.list.filter((entry) => entry.card.oracleId === card.oracleId) ?? []
  const copies = entries.reduce((sum, { quantity }) => sum + quantity, 0)
  const elsewhere = card.decks.filter(({ id }) => id !== deck?.id)
  const deckCount = new Set(elsewhere.map(({ id }) => id)).size

  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {deck ? describeCopies(copies, deck.name) : describeDecks(deckCount)}
      </Title>
      {deck && entries.length > 0 && (
        <ul className={copyClasses.entries}>
          {entries.map((entry) => (
            <EntryRow key={`${entry.section} ${entry.card.id}`} deck={deck} entry={entry} card={card} />
          ))}
        </ul>
      )}
      {!deck && <DeckLinks decks={elsewhere} />}
      {target ? (
        <AddToDeck card={card} target={target} decks={deck ? [] : decks} variant={deck ? 'filled' : 'default'} />
      ) : (
        <Button component={Link} to="/decks" variant="default" leftSection={<IconPlus size={16} />}>
          Deck anlegen
        </Button>
      )}
      {deck && <PrintingSwitch deck={deck} entries={entries} card={card} />}
      {deck && deckCount > 0 && (
        <>
          <Title order={4} size="sm" mt="md">
            Auch in
          </Title>
          <DeckLinks decks={elsewhere} />
        </>
      )}
    </section>
  )
}

const describeCopies = (copies: number, deck: string) =>
  copies === 0 ? `Noch nicht in „${deck}“` : `${copies}× in „${deck}“`

function describeDecks(count: number): string {
  if (count === 0) return 'Noch in keinem Deck'
  return count === 1 ? 'In 1 Deck' : `In ${count} Decks`
}

function DeckLinks({ decks }: { decks: CardDetail['decks'] }) {
  if (!decks.length) return null
  return (
    <ul className={classes.links}>
      {decks.map(({ id, name, built, section, quantity }) => (
        <li key={`${id} ${section}`}>
          <Link to="/decks/$deckId" params={{ deckId: String(id) }}>
            {name}
          </Link>
          <span>
            {quantity}× {SECTION_LABEL[section]}
            {!built && ', Idee'}
          </span>
        </li>
      ))}
    </ul>
  )
}

type AddProps = { card: CardDetail; target: Deck; decks: Deck[]; variant: 'filled' | 'default' }

/** With other decks to choose from the menu lists them, otherwise the sections of the deck. */
function AddToDeck({ card, target, decks, variant }: AddProps) {
  const edit = useEditDeck(target.id)
  const add = (section: Section) =>
    edit.mutate({
      changes: [{ cardId: card.id, section, quantity: 1 }],
      message: describeEdit(card.name, 1, target.name),
    })
  useShortcuts({ d: () => add('main') })
  return (
    <Group gap={2} wrap="nowrap">
      <Button
        className={copyClasses.add}
        variant={variant}
        leftSection={<IconPlus size={16} />}
        onClick={() => add('main')}
      >
        Zu „{target.name}“ hinzufügen
      </Button>
      <Menu position="bottom-end" width={240}>
        <Menu.Target>
          <Button
            className={copyClasses.options}
            variant={variant}
            aria-label={decks.length ? 'Anderes Deck wählen' : 'Bereich wählen'}
          >
            <IconChevronDown size={16} />
          </Button>
        </Menu.Target>
        <Menu.Dropdown className={classes.menu}>
          {decks.length
            ? decks.map((deck) => <DeckItem key={deck.id} deck={deck} card={card} />)
            : SECTION_OPTIONS.map(({ value, label }) => (
                <Menu.Item key={value} onClick={() => add(value)}>
                  {label}
                </Menu.Item>
              ))}
        </Menu.Dropdown>
      </Menu>
    </Group>
  )
}

function DeckItem({ deck, card }: { deck: Deck; card: CardDetail }) {
  const edit = useEditDeck(deck.id)
  return (
    <Menu.Item
      onClick={() =>
        edit.mutate({
          changes: [{ cardId: card.id, section: 'main', quantity: 1 }],
          message: describeEdit(card.name, 1, deck.name),
        })
      }
    >
      {deck.name}
    </Menu.Item>
  )
}

function EntryRow({ deck, entry, card }: { deck: Deck; entry: DeckCard; card: CardDetail }) {
  const edit = useEditDeck(deck.id)
  const { section, quantity } = entry
  const cardId = entry.card.id
  return (
    <li>
      <QuantityStepper
        value={quantity}
        label={card.name}
        onChange={(next) =>
          edit.mutate({
            changes: [{ cardId, section, quantity: next - quantity }],
            message: describeEdit(card.name, next - quantity),
          })
        }
      />
      {cardId !== card.id && (
        <span className={classes.printing}>
          {entry.card.setCode.toUpperCase()} #{entry.card.collectorNumber}
        </span>
      )}
      <Select
        aria-label={`Bereich für ${card.name}`}
        className={classes.section}
        size="xs"
        allowDeselect={false}
        data={SECTION_OPTIONS}
        value={section}
        onChange={(next) =>
          next &&
          edit.mutate({
            changes: [
              { cardId, section, quantity: -quantity },
              { cardId, section: next, quantity },
            ],
            message: `${quantity}× ${card.name} verschoben: ${SECTION_LABEL[next]}`,
          })
        }
      />
    </li>
  )
}

function PrintingSwitch({ deck, entries, card }: { deck: Deck; entries: DeckCard[]; card: CardDetail }) {
  const edit = useEditDeck(deck.id)
  const others = entries.filter((entry) => entry.card.id !== card.id)
  if (!others.length) return null
  return (
    <Button
      variant="default"
      fullWidth
      mt="xs"
      leftSection={<IconReplace size={16} />}
      onClick={() =>
        edit.mutate({
          changes: others.flatMap(({ section, quantity, card: { id } }) => [
            { cardId: id, section, quantity: -quantity },
            { cardId: card.id, section, quantity },
          ]),
          message: `${card.name}: Druck gewechselt`,
        })
      }
    >
      Im Deck diesen Druck nehmen
    </Button>
  )
}
