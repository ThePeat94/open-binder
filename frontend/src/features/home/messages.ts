import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    yourCollection: 'Your collection',
    worth: (value: string) => `Worth ${value}`,
    more: (percent: string, days: string) => `${percent} more than ${days} days ago`,
    less: (percent: string, days: string) => `${percent} less than ${days} days ago`,
    empty: 'Room for your cards',
    howToStart: 'Scan them with your phone, look them up, or bring them along from another app.',

    scanCards: 'Scan cards',
    findCard: 'Find a card',
    importCards: 'Import a list',
    settings: 'Settings',

    collections: 'Collections',
    allCollections: 'All collections',
    newCollection: 'Create a collection',
    collectionIdeas: 'For example one per binder or box.',
    decks: 'Decks',
    allDecks: 'All decks',
    newDeck: 'Build a deck',
    deckIdeas: 'From any cards, no matter if you own them.',
    recentlyAdded: 'Recently added',
    showAll: 'Show all',
  },
  de: {
    yourCollection: 'Deine Sammlung',
    worth: (value) => `${value} wert`,
    more: (percent, days) => `${percent} mehr als vor ${days} Tagen`,
    less: (percent, days) => `${percent} weniger als vor ${days} Tagen`,
    empty: 'Platz für deine Karten',
    howToStart: 'Scanne sie mit dem Handy, such sie heraus oder bring sie aus einer anderen App mit.',

    scanCards: 'Karten scannen',
    findCard: 'Karte suchen',
    importCards: 'Liste importieren',
    settings: 'Einstellungen',

    collections: 'Kollektionen',
    allCollections: 'Alle Kollektionen',
    newCollection: 'Kollektion anlegen',
    collectionIdeas: 'Zum Beispiel eine pro Ordner oder Box.',
    decks: 'Decks',
    allDecks: 'Alle Decks',
    newDeck: 'Deck bauen',
    deckIdeas: 'Aus beliebigen Karten, egal ob du sie hast.',
    recentlyAdded: 'Zuletzt hinzugefügt',
    showAll: 'Alle zeigen',
  },
})
