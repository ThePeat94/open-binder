import { Link } from '@tanstack/react-router'
import { formatCount } from '../../format.ts'
import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    collections: 'Collections',
    search: 'Search',
    searchCollections: 'Search collections',
    sortBy: 'Sort by',
    numberOfCards: 'Number of cards',
    showAsTiles: 'Show as tiles',
    showAsList: 'Show as a list',
    noCollectionFound: (name: string) => `No collection has “${name}” in its name.`,
    showAllCollections: 'Show all collections',
    shares: 'Shares',
    nothingOwned: (
      <>
        This is where you see what you own. Import your cards from another app, or create a collection, for example for
        a binder or a box, and add cards from the <Link to="/cards">card search</Link>.
      </>
    ),
    valueOverTime: 'Value over time',
    sharesBy: 'Shares by',
    measure: { cards: 'Cards', value: 'Value' },
    others: (count: number) => `${formatCount(count)} others`,

    name: 'Name',
    newCollection: 'New collection',
    newCollectionName: 'Name of the new collection',
    newCollectionExample: 'Red binder, Commander box…',
    createCollection: 'Create collection',
    createAndAdd: 'Create and add',
    add: (cards: string) => `Add ${cards}`,

    backToCollections: 'Back to your collections',
    optionsFor: (collection: string) => `Options for “${collection}”`,
    pin: 'Pin',
    unpin: 'Unpin',
    edit: 'Edit',
    exportCsv: 'Export as CSV',
    delete: 'Delete',
    editCollection: 'Edit collection',
    colors: {
      teal: 'Teal',
      amber: 'Amber',
      blue: 'Blue',
      orange: 'Orange',
      red: 'Red',
      green: 'Green',
      violet: 'Violet',
      pink: 'Pink',
      gray: 'Gray',
    },
    note: 'Note',
    noteExample: 'Where it stands, what belongs in it…',
    mostValuableCard: 'The most valuable card',
    pinned: 'Pinned',
    whatPinningDoes: 'Stands before the others, and beside every page on a wide screen.',
    save: 'Save',
    deleteCollection: 'Delete collection',
    deleteQuestion: (name: string) => `Delete “${name}”?`,
    deleteWarning: (cards: string) => `You will lose the entries for ${cards}. This cannot be undone.`,
    collectionIsEmpty: 'This collection is empty.',
    cancel: 'Cancel',

    recentlyAdded: 'Recently added',
    newest: 'Newest',
    manaValue: 'Mana value',
    manaValueOf: (value: number) => `Mana value ${formatCount(value)}`,
    color: 'Color',
    multicolored: 'Multicolored',
    colorless: 'Colorless',
    cardType: 'Card type',
    rarity: 'Rarity',
    searchIn: (collection: string) => `Search in “${collection}”`,
    showCards: (cards: string) => `Show ${cards}`,
    collectionGone: (
      <>
        This collection no longer exists. <Link to="/collections">Back to your collections</Link>
      </>
    ),
    unsorted: 'You own these cards, but they are not in a collection yet.',
    addAll: 'Add all to a collection',
    noMatch: 'No card in this collection matches your search.',
    nothingToSort: 'There is nothing left to sort here.',
    noCards: (
      <>
        No cards yet. Find one in the <Link to="/cards">card search</Link> and add it there.
      </>
    ),

    quantity: 'Quantity',
    card: 'Card',
    set: 'Set',
    finish: 'Finish',
    collection: 'Collection',
    price: 'Price',
    value: 'Value',

    select: 'Select',
    selectCards: 'Select cards',
    selectedCards: 'Selected cards',
    selected: 'selected',
    endSelection: 'End selection',
    selectAll: 'Select all',
    all: 'All',
    selectNone: 'Select none',
    none: 'None',
    move: 'Move',
    moveCards: (cards: string) => `Move ${cards}`,
    createAndMove: 'Create and move',
    copyToDeck: 'Copy to deck',
    toDeck: 'To deck',
    copyCards: (cards: string) => `Copy ${cards} to a deck`,
    remove: 'Remove',
    removeQuestion: (cards: string) => `Remove ${cards}?`,
    removeWarning: 'They will be gone from your collection. You can undo this for 30 seconds.',
    removeCards: 'Remove cards',

    importCards: 'Import cards',
    importInto: (collection: string) => `Import into “${collection}”`,
    howToExport: (
      <>
        Export your cards as CSV in the other app and choose the file here. In ManaBox you can do that under{' '}
        <strong>Collection</strong> with the menu at the top right.
      </>
    ),
    chooseFile: 'Choose file',
    pasteList: 'Or paste a list',
    listFormat: 'One card per line. Set and number are optional, *F* means foil.',
    listExample: '4 Lightning Bolt\n1 Sol Ring (MSC) 211 *F*',
    checkList: 'Check the list',
    back: 'Back',
    searching: 'Looking up the cards…',
    cardsFrom: (cards: string, source: string) => `${cards} from ${source}`,
    cardsFound: (cards: string) => `${cards} found`,
    chooseOther: 'Choose another',
    onlyMissing: 'Do not count existing cards twice',
    presentInFile: (cards: string, count: number) =>
      `${cards} from the file ${count === 1 ? 'is' : 'are'} already there.`,
    presentInList: (cards: string, count: number) =>
      `${cards} from the list ${count === 1 ? 'is' : 'are'} already there.`,
    allPresent: 'All cards are already there',
    import: (cards: string) => `Import ${cards}`,

    whereTo: 'Where should the cards go?',
    onePerFolder: 'One collection per binder',
    toNewCollection: 'New collection…',
    foldersInFile: 'Binders in the file',
    noFolder: 'No binder',
    list: 'list',
    deck: 'deck',
    toExisting: 'goes into the existing collection',
    becomesNew: 'new collection',
    listsAndDecks:
      'Only include lists and decks if you own their cards and the cards are not in one of the binders already.',

    linesLeftOut: (count: number) =>
      count === 1 ? 'One line was left out' : `${formatCount(count)} lines were left out`,
    printingsToCheck: (count: number) =>
      count === 1 ? 'Check the printing of one card' : `Check the printing of ${formatCount(count)} cards`,
    more: (count: string) => `and ${count} more`,
  },
  de: {
    collections: 'Kollektionen',
    search: 'Suchen',
    searchCollections: 'Kollektionen suchen',
    sortBy: 'Sortieren nach',
    numberOfCards: 'Anzahl Karten',
    showAsTiles: 'Als Kacheln zeigen',
    showAsList: 'Als Liste zeigen',
    noCollectionFound: (name) => `Keine Kollektion hat „${name}“ im Namen.`,
    showAllCollections: 'Alle Kollektionen zeigen',
    shares: 'Anteile',
    nothingOwned: (
      <>
        Hier siehst du, was du besitzt. Importiere deine Karten aus einer anderen App, oder leg eine Kollektion an, zum
        Beispiel für einen Ordner oder eine Box, und füge Karten über die <Link to="/cards">Kartensuche</Link> hinzu.
      </>
    ),
    valueOverTime: 'Wertverlauf',
    sharesBy: 'Anteile nach',
    measure: { cards: 'Karten', value: 'Wert' },
    others: (count) => `${formatCount(count)} weitere`,

    name: 'Name',
    newCollection: 'Neue Kollektion',
    newCollectionName: 'Name der neuen Kollektion',
    newCollectionExample: 'Roter Ordner, Commander-Box …',
    createCollection: 'Kollektion anlegen',
    createAndAdd: 'Anlegen und hinzufügen',
    add: (cards) => `${cards} hinzufügen`,

    backToCollections: 'Zur Übersicht',
    optionsFor: (collection) => `Optionen für „${collection}“`,
    pin: 'Anpinnen',
    unpin: 'Nicht mehr anpinnen',
    edit: 'Bearbeiten',
    exportCsv: 'Als CSV exportieren',
    delete: 'Löschen',
    editCollection: 'Kollektion bearbeiten',
    colors: {
      teal: 'Türkis',
      amber: 'Bernstein',
      blue: 'Blau',
      orange: 'Orange',
      red: 'Rot',
      green: 'Grün',
      violet: 'Violett',
      pink: 'Rosa',
      gray: 'Grau',
    },
    note: 'Notiz',
    noteExample: 'Wo sie steht, was hineingehört …',
    mostValuableCard: 'Die wertvollste Karte',
    pinned: 'Angepinnt',
    whatPinningDoes: 'Steht vor den anderen und auf breiten Bildschirmen neben jeder Seite.',
    save: 'Speichern',
    deleteCollection: 'Kollektion löschen',
    deleteQuestion: (name) => `„${name}“ löschen?`,
    deleteWarning: (cards) => `Dabei gehen die Einträge für ${cards} verloren. Das lässt sich nicht rückgängig machen.`,
    collectionIsEmpty: 'Die Kollektion ist leer.',
    cancel: 'Abbrechen',

    recentlyAdded: 'Zuletzt dazu',
    newest: 'Neueste',
    manaValue: 'Manawert',
    manaValueOf: (value) => `Manawert ${formatCount(value)}`,
    color: 'Farbe',
    multicolored: 'Mehrfarbig',
    colorless: 'Farblos',
    cardType: 'Kartentyp',
    rarity: 'Seltenheit',
    searchIn: (collection) => `In „${collection}“ suchen`,
    showCards: (cards) => `${cards} zeigen`,
    collectionGone: (
      <>
        Diese Kollektion gibt es nicht mehr. <Link to="/collections">Zur Übersicht</Link>
      </>
    ),
    unsorted: 'Diese Karten gehören dir, liegen aber noch in keiner Kollektion.',
    addAll: 'Alle zu Kollektion hinzufügen',
    noMatch: 'In dieser Kollektion passt keine Karte zur Suche.',
    nothingToSort: 'Hier ist nichts mehr zu sortieren.',
    noCards: (
      <>
        Noch keine Karten. Such eine in der <Link to="/cards">Kartensuche</Link> und füge sie dort hinzu.
      </>
    ),

    quantity: 'Anzahl',
    card: 'Karte',
    set: 'Set',
    finish: 'Ausführung',
    collection: 'Kollektion',
    price: 'Preis',
    value: 'Wert',

    select: 'Auswählen',
    selectCards: 'Karten auswählen',
    selectedCards: 'Ausgewählte Karten',
    selected: 'ausgewählt',
    endSelection: 'Auswahl beenden',
    selectAll: 'Alle auswählen',
    all: 'Alle',
    selectNone: 'Keine auswählen',
    none: 'Keine',
    move: 'Verschieben',
    moveCards: (cards) => `${cards} verschieben`,
    createAndMove: 'Anlegen und verschieben',
    copyToDeck: 'In ein Deck kopieren',
    toDeck: 'In ein Deck',
    copyCards: (cards) => `${cards} in ein Deck kopieren`,
    remove: 'Entfernen',
    removeQuestion: (cards) => `${cards} entfernen?`,
    removeWarning: 'Sie sind dann nicht mehr in deiner Sammlung. Du kannst das 30 Sekunden lang rückgängig machen.',
    removeCards: 'Karten entfernen',

    importCards: 'Karten importieren',
    importInto: (collection) => `In „${collection}“ importieren`,
    howToExport: (
      <>
        Exportiere deine Karten in der anderen App als CSV und wähl die Datei hier aus. In ManaBox geht das im Bereich{' '}
        <strong>Collection</strong> über das Menü oben rechts.
      </>
    ),
    chooseFile: 'Datei auswählen',
    pasteList: 'Oder eine Liste einfügen',
    listFormat: 'Eine Karte pro Zeile. Set und Nummer dürfen fehlen, *F* steht für Foil.',
    listExample: '4 Lightning Bolt\n1 Sol Ring (MSC) 211 *F*',
    checkList: 'Liste prüfen',
    back: 'Zurück',
    searching: 'Die Karten werden gesucht …',
    cardsFrom: (cards, source) => `${cards} aus ${source}`,
    cardsFound: (cards) => `${cards} gefunden`,
    chooseOther: 'Andere wählen',
    onlyMissing: 'Vorhandene Karten nicht doppelt zählen',
    presentInFile: (cards, count) => `${cards} aus der Datei ${count === 1 ? 'liegt' : 'liegen'} schon dort.`,
    presentInList: (cards, count) => `${cards} aus der Liste ${count === 1 ? 'liegt' : 'liegen'} schon dort.`,
    allPresent: 'Alle Karten sind schon da',
    import: (cards) => `${cards} importieren`,

    whereTo: 'Wohin damit?',
    onePerFolder: 'Eine Kollektion pro Ordner',
    toNewCollection: 'Neue Kollektion …',
    foldersInFile: 'Ordner in der Datei',
    noFolder: 'Ohne Ordner',
    list: 'Liste',
    deck: 'Deck',
    toExisting: 'kommt zur vorhandenen Kollektion',
    becomesNew: 'neue Kollektion',
    listsAndDecks:
      'Wähl Listen und Decks nur dazu, wenn du ihre Karten besitzt und sie nicht schon in einem Ordner stehen.',

    linesLeftOut: (count) => (count === 1 ? 'Eine Zeile fehlt' : `${formatCount(count)} Zeilen fehlen`),
    printingsToCheck: (count) =>
      count === 1
        ? 'Bei einer Karte solltest du den Druck prüfen'
        : `Bei ${formatCount(count)} Karten solltest du den Druck prüfen`,
    more: (count) => `und ${count} weitere`,
  },
})
