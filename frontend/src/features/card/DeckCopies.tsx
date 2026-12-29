import { Button, Menu, Select, Title } from '@mantine/core'
import { IconPlus, IconReplace } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { decksQuery, useEditDeck } from '../../api/decks.ts'
import { ManaDots } from '../../components/ManaDots.tsx'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { fullName, printingCode, SECTION_LABEL } from '../../format.ts'
import type { CardDetail } from '../../shared/api.ts'
import {
  type Deck,
  type DeckCard,
  type DeckDetail,
  type DeckSummary,
  SECTIONS,
  type Section,
} from '../../shared/decks.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { describeEdit } from '../decks/describe.ts'
import { t as deckTexts } from '../decks/messages.ts'
import { COMMANDER_FOUND, useDeckUrl } from '../decks/useDeckSearch.ts'
import classes from './DeckCopies.module.css'
import { t } from './messages.ts'
import copyClasses from './OwnedCopies.module.css'
import { MoreButton, SplitButton } from './SplitButton.tsx'

const SECTION_OPTIONS = SECTIONS.map((section) => ({ value: section, label: SECTION_LABEL[section] }))

/** On the page of a deck its copies can be changed and moved. Elsewhere the card goes to the last changed deck. */
export const DeckCopies = ({ card, deck }: { card: CardDetail; deck: DeckDetail | undefined }) =>
  deck ? <CopiesHere card={card} deck={deck} /> : <CopiesInDecks card={card} />

function CopiesHere({ card, deck }: { card: CardDetail; deck: DeckDetail }) {
  const decks = useQuery(decksQuery).data ?? []
  const { to, update }: { to: Section; update: (patch: object) => void } = useDeckUrl()
  const edit = useEditDeck(deck.id)
  const add = (section: Section) => {
    edit.mutate({ changes: [{ cardId: card.id, section, quantity: 1 }], message: describeEdit(fullName(card), 1) })
    if (section === 'commander' && to === 'commander') update(COMMANDER_FOUND)
  }
  useShortcuts({ d: () => add(to) })
  const entries = deck.list.filter((entry) => entry.card.oracleId === card.oracleId)
  const copies = entries.reduce((sum, { quantity }) => sum + quantity, 0)
  const freeSections = SECTIONS.filter(
    (section) => !entries.some((entry) => entry.card.id === card.id && entry.section === section),
  )
  const sections = (
    <Menu.Dropdown>
      {freeSections.map((section) => (
        <Menu.Item key={section} onClick={() => add(section)}>
          {SECTION_LABEL[section]}
        </Menu.Item>
      ))}
    </Menu.Dropdown>
  )
  const elsewhere = card.decks.filter(({ id }) => id !== deck.id)
  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {t.copiesInDeck(copies, deck.name)}
      </Title>
      {entries.length > 0 ? (
        <>
          <ul className={copyClasses.entries}>
            {entries.map((entry) => (
              <EntryRow key={`${entry.section} ${entry.card.id}`} deck={deck} entry={entry} card={card} />
            ))}
          </ul>
          <PrintingSwitch deck={deck} entries={entries} card={card} />
          <Menu position="bottom-start" width={240}>
            <Menu.Target>
              <Button variant="subtle" leftSection={<IconPlus size={16} />}>
                {deckTexts.addToOther}
              </Button>
            </Menu.Target>
            {sections}
          </Menu>
        </>
      ) : (
        <SplitButton
          label={to === 'main' ? t.addTo(deck.name) : deckTexts.targets[to]}
          variant="filled"
          onClick={() => add(to)}
        >
          <Menu position="bottom-end" width={240}>
            <Menu.Target>
              <MoreButton aria-label={t.chooseSection} variant="filled" />
            </Menu.Target>
            {sections}
          </Menu>
        </SplitButton>
      )}
      {elsewhere.length > 0 && (
        <>
          <Title order={4} size="sm" mt="md">
            {t.alsoIn}
          </Title>
          <DeckLinks links={elsewhere} decks={decks} />
        </>
      )}
    </section>
  )
}

function CopiesInDecks({ card }: { card: CardDetail }) {
  const decks = (useQuery(decksQuery).data ?? []).filter(({ archived }) => !archived)
  const [target] = decks
  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {t.inDecks(new Set(card.decks.map(({ id }) => id)).size)}
      </Title>
      <DeckLinks links={card.decks} decks={decks} />
      {target ? (
        <AddToDeck card={card} target={target} decks={decks} />
      ) : (
        <Button component={Link} to="/decks" variant="default" leftSection={<IconPlus size={16} />}>
          {t.createDeck}
        </Button>
      )}
    </section>
  )
}

function DeckLinks({ links, decks }: { links: CardDetail['decks']; decks: DeckSummary[] }) {
  if (!links.length) return null
  return (
    <ul className={classes.links}>
      {links.map(({ id, name, built, section, quantity }) => (
        <li key={`${id} ${section}`}>
          <ManaDots colors={decks.find((deck) => deck.id === id)?.colors ?? []} />
          <Link to="/decks/$deckId" params={{ deckId: String(id) }}>
            {name}
          </Link>
          <span>{t.inSection(quantity, SECTION_LABEL[section], !built)}</span>
        </li>
      ))}
    </ul>
  )
}

function useAddToMain(card: CardDetail, deck: Deck) {
  const edit = useEditDeck(deck.id)
  return () =>
    edit.mutate({
      changes: [{ cardId: card.id, section: 'main', quantity: 1 }],
      message: describeEdit(fullName(card), 1, deck.name),
    })
}

function AddToDeck({ card, target, decks }: { card: CardDetail; target: Deck; decks: Deck[] }) {
  const add = useAddToMain(card, target)
  useShortcuts({ d: add })
  return (
    <SplitButton label={t.addTo(target.name)} variant="default" onClick={add}>
      <Menu position="bottom-end" width={240}>
        <Menu.Target>
          <MoreButton aria-label={t.chooseDeck} variant="default" />
        </Menu.Target>
        <Menu.Dropdown className={classes.menu}>
          {decks.map((deck) => (
            <DeckItem key={deck.id} deck={deck} card={card} />
          ))}
        </Menu.Dropdown>
      </Menu>
    </SplitButton>
  )
}

function DeckItem({ deck, card }: { deck: Deck; card: CardDetail }) {
  return <Menu.Item onClick={useAddToMain(card, deck)}>{deck.name}</Menu.Item>
}

function EntryRow({ deck, entry, card }: { deck: Deck; entry: DeckCard; card: CardDetail }) {
  const edit = useEditDeck(deck.id)
  const { section, quantity } = entry
  const cardId = entry.card.id
  const name = fullName(entry.card)
  return (
    <li>
      <QuantityStepper
        value={quantity}
        label={name}
        onChange={(next) =>
          edit.mutate({
            changes: [{ cardId, section, quantity: next - quantity }],
            message: describeEdit(name, next - quantity),
          })
        }
      />
      {cardId !== card.id && <span className={classes.printing}>{printingCode(entry.card)}</span>}
      <Select
        aria-label={t.sectionOf(name)}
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
            message: t.moved(quantity, name, SECTION_LABEL[next]),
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
          message: t.printingSwitched(fullName(card)),
        })
      }
    >
      {t.useThisPrinting}
    </Button>
  )
}
