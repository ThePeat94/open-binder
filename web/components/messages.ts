import { defineMessages } from '../i18n.ts'

export const t = defineMessages({
  en: {
    areas: 'Areas',
    home: 'Home',
    cards: 'Cards',
    scan: 'Scan',
    collections: 'Collections',
    decks: 'Decks',
    sets: 'Sets',
    allCards: 'All cards',
    pinned: 'Pinned',
    settings: 'Settings',

    filters: 'Filters',
    help: 'Help',

    installation: 'Installation',
    asApp: 'Deck Tracker as an app',
    install: 'Install',
    closeHint: 'Close hint',

    updating: (percent: string) => `Card data: ${percent}`,

    cover: 'Cover',

    undo: 'Undo',
    tryAgain: 'Try again',
    showAsTable: 'Show as a table',
    showAsPictures: 'Show as pictures',
    showAsTiles: 'Show as tiles',
    showAsList: 'Show as a list',
    sortBy: 'Sort by',
    sortAscending: 'Sort ascending',
    sortDescending: 'Sort descending',

    remove: (card: string) => `Remove ${card}`,
    oneLess: (card: string) => `${card}: one less`,
    oneMore: (card: string) => `${card}: one more`,
    quantity: (card: string) => `${card}: quantity`,
    enterQuantity: (card: string, quantity: number) => `${card}: ${quantity}, enter a quantity`,
  },
  de: {
    areas: 'Bereiche',
    home: 'Start',
    cards: 'Karten',
    scan: 'Scannen',
    collections: 'Kollektionen',
    decks: 'Decks',
    sets: 'Sets',
    allCards: 'Alle Karten',
    pinned: 'Angepinnt',
    settings: 'Einstellungen',

    filters: 'Filter',
    help: 'Hilfe',

    installation: 'Installation',
    asApp: 'Deck Tracker als App',
    install: 'Installieren',
    closeHint: 'Hinweis schließen',

    updating: (percent) => `Kartendaten: ${percent}`,

    cover: 'Titelbild',

    undo: 'Rückgängig',
    tryAgain: 'Noch einmal versuchen',
    showAsTable: 'Als Tabelle zeigen',
    showAsPictures: 'Als Bilder zeigen',
    showAsTiles: 'Als Kacheln zeigen',
    showAsList: 'Als Liste zeigen',
    sortBy: 'Sortieren nach',
    sortAscending: 'Aufsteigend sortieren',
    sortDescending: 'Absteigend sortieren',

    remove: (card) => `${card} entfernen`,
    oneLess: (card) => `${card}: eine weniger`,
    oneMore: (card) => `${card}: eine mehr`,
    quantity: (card) => `${card}: Anzahl`,
    enterQuantity: (card, quantity) => `${card}: ${quantity}, Anzahl eingeben`,
  },
})
