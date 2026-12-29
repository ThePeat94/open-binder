import { Button, Menu, Select, Title } from '@mantine/core'
import { IconPlus, IconReplace } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { decksQuery, useEditDeck } from '../../api/decks.ts'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { fullName, printingCode, SECTION_LABEL } from '../../format.ts'
import type { CardDetail } from '../../shared/api.ts'
import { type Deck, type DeckCard, type DeckDetail, SECTIONS, type Section } from '../../shared/decks.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { describeEdit } from '../decks/describe.ts'
import { t as deckTexts } from '../decks/messages.ts'
import { COMMANDER_FOUND, useDeckUrl } from '../decks/useDeckSearch.ts'
import classes from './CopiesHere.module.css'
import { DeckLinks } from './DeckLinks.tsx'
import entryList from './entryList.module.css'
import { t } from './messages.ts'
import { MoreButton, SplitButton } from './SplitButton.tsx'

const SECTION_OPTIONS = SECTIONS.map((section) => ({ value: section, label: SECTION_LABEL[section] }))

/** The copies in the deck whose page is open, to change and to move them. */
export function CopiesHere({ card, deck }: { card: CardDetail; deck: DeckDetail }) {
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
          <ul className={entryList.entries}>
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
