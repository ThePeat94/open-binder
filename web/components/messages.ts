import { defineMessages } from '../i18n.ts'

export const t = defineMessages({
  en: {
    areas: 'Areas',
    cards: 'Cards',
    scan: 'Scan',
    collections: 'Collections',
    decks: 'Decks',
    sets: 'Sets',

    filters: 'Filters',
    lightDesign: 'Light design',
    darkDesign: 'Dark design',
    help: 'Help',
    installAsApp: 'Install as an app',

    installation: 'Installation',
    asApp: 'Deck Tracker as an app',
    install: 'Install',
    closeHint: 'Close hint',

    printings: (count: string) => `${count} printings`,
    pricesFrom: (day: string) => `Prices from ${day}`,
    updating: (percent: string) => `Updating: ${percent}`,
    update: 'Update',
    source: 'Data: Scryfall',
    legal:
      'Card data and pictures: Scryfall. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.',

    undo: 'Undo',
    tryAgain: 'Try again',
    showAsTable: 'Show as a table',
    showAsPictures: 'Show as pictures',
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
    cards: 'Karten',
    scan: 'Scannen',
    collections: 'Sammlung',
    decks: 'Decks',
    sets: 'Sets',

    filters: 'Filter',
    lightDesign: 'Helles Design',
    darkDesign: 'Dunkles Design',
    help: 'Hilfe',
    installAsApp: 'Als App installieren',

    installation: 'Installation',
    asApp: 'Deck Tracker als App',
    install: 'Installieren',
    closeHint: 'Hinweis schließen',

    printings: (count) => `${count} Drucke`,
    pricesFrom: (day) => `Preise vom ${day}`,
    updating: (percent) => `Wird aktualisiert: ${percent}`,
    update: 'Aktualisieren',
    source: 'Daten: Scryfall',
    legal:
      'Kartendaten und Bilder: Scryfall. Inoffizieller Fan-Inhalt nach der Fan Content Policy, nicht von Wizards of the Coast genehmigt oder unterstützt. Teile der Materialien sind Eigentum von Wizards of the Coast. © Wizards of the Coast LLC.',

    undo: 'Rückgängig',
    tryAgain: 'Noch einmal versuchen',
    showAsTable: 'Als Tabelle zeigen',
    showAsPictures: 'Als Bilder zeigen',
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
