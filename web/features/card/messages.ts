import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    cardDetails: 'Card details',
    previousCard: 'Previous card',
    nextCard: 'Next card',
    close: 'Close',
    unknownCard: 'This card is not in the database.',
    loyalty: (loyalty: string) => `Loyalty ${loyalty}`,
    turnOver: 'Turn card over',
    normal: 'Normal',
    foil: 'Foil',
    etched: 'Etched',
    viewOnCardmarket: 'View on Cardmarket',
    viewOnScryfall: 'View on Scryfall',
    printings: (count: number) => (count === 1 ? '1 printing' : `${count} printings`),
    legalIn: 'Legal in',
    banned: (format: string) => `${format} (banned)`,
    restricted: (format: string) => `${format} (restricted)`,
    artist: (artist: string) => `Illustrated by ${artist}`,

    tags: 'Tags',
    tagsExample: 'Trade, Commander staple…',

    addTo: (name: string) => `Add to “${name}”`,
    addsTo: 'Adds to',

    copiesInDeck: (copies: number, deck: string) => (copies === 0 ? `Not in “${deck}” yet` : `${copies}× in “${deck}”`),
    inDecks(count: number) {
      if (count === 0) return 'Not in any deck yet'
      return count === 1 ? 'In 1 deck' : `In ${count} decks`
    },
    inSection: (copies: number, section: string, isIdea: boolean) => `${copies}× ${section}${isIdea ? ', idea' : ''}`,
    alsoIn: 'Also in',
    createDeck: 'Create deck',
    chooseDeck: 'Choose another deck',
    chooseSection: 'Choose a section',
    sectionOf: (card: string) => `Section for ${card}`,
    moved: (copies: number, card: string, section: string) => `Moved ${copies}× ${card} to ${section}`,
    printingSwitched: (card: string) => `Switched the printing of ${card}`,
    useThisPrinting: 'Use this printing in the deck',

    notOwned: 'Not in your collection yet',
    owned: (copies: string) => `${copies}× in your collection`,
    addToCollection: 'Add to your collection',
    chooseCopy: 'Choose finish, language and condition',
    editEntry: 'Edit entry',
    collection: 'Collection',
    finish: 'Finish',
    language: 'Language',
    condition: 'Condition',
  },
  de: {
    cardDetails: 'Kartendetails',
    previousCard: 'Vorherige Karte',
    nextCard: 'Nächste Karte',
    close: 'Schließen',
    unknownCard: 'Diese Karte ist nicht in der Datenbank.',
    loyalty: (loyalty) => `Loyalität ${loyalty}`,
    turnOver: 'Karte umdrehen',
    normal: 'Normal',
    foil: 'Foil',
    etched: 'Etched',
    viewOnCardmarket: 'Bei Cardmarket ansehen',
    viewOnScryfall: 'Bei Scryfall ansehen',
    printings: (count) => (count === 1 ? '1 Druck' : `${count} Drucke`),
    legalIn: 'Spielbar in',
    banned: (format) => `${format} (gebannt)`,
    restricted: (format) => `${format} (max. 1)`,
    artist: (artist) => `Illustration: ${artist}`,

    tags: 'Tags',
    tagsExample: 'Trade, Commander-Staple …',

    addTo: (name) => `Zu „${name}“ hinzufügen`,
    addsTo: 'Kommt in',

    copiesInDeck: (copies, deck) => (copies === 0 ? `Noch nicht in „${deck}“` : `${copies}× in „${deck}“`),
    inDecks(count) {
      if (count === 0) return 'Noch in keinem Deck'
      return count === 1 ? 'In 1 Deck' : `In ${count} Decks`
    },
    inSection: (copies, section, isIdea) => `${copies}× ${section}${isIdea ? ', Idee' : ''}`,
    alsoIn: 'Auch in',
    createDeck: 'Deck anlegen',
    chooseDeck: 'Anderes Deck wählen',
    chooseSection: 'Bereich wählen',
    sectionOf: (card) => `Bereich für ${card}`,
    moved: (copies, card, section) => `${copies}× ${card} verschoben: ${section}`,
    printingSwitched: (card) => `${card}: Druck gewechselt`,
    useThisPrinting: 'Im Deck diesen Druck nehmen',

    notOwned: 'Noch nicht in deiner Sammlung',
    owned: (copies) => `${copies}× in deiner Sammlung`,
    addToCollection: 'Zur Sammlung hinzufügen',
    chooseCopy: 'Ausführung, Sprache und Zustand wählen',
    editEntry: 'Eintrag bearbeiten',
    collection: 'Kollektion',
    finish: 'Ausführung',
    language: 'Sprache',
    condition: 'Zustand',
  },
})
