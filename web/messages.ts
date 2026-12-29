import { defineMessages } from './i18n.ts'

export const t = defineMessages({
  en: {
    serverStatus: (status: number) => `The server answers with status ${status}.`,
    serverUnreachable: 'The server does not answer. Check your internet connection.',
    computerUnreachable: 'The server does not answer. Is the app still running in the terminal?',
    copyFailed: 'The browser has prevented copying.',
    fileTooLarge: 'The file is larger than 10 MB. That is probably not a list of cards.',
    notATextFile: 'This is not a text file. Export your cards as CSV in the other app.',

    cardAdded: (card: string, copies: number) => `Your collection now has ${copies}× ${card}.`,
    cardAddedTo: (card: string, copies: number, collection: string) => `“${collection}” now has ${copies}× ${card}.`,
    addedTo: (cards: string, collection: string) => `Added ${cards} to “${collection}”`,
    added: (cards: string) => `Added ${cards}`,
    movedTo: (cards: string, collection: string) => `Moved ${cards} to “${collection}”`,
    copiedToDeck: (cards: string, deck: string) => `Copied ${cards} to “${deck}”`,
    leftOut: (cards: string, format: string) => `Left out ${cards}, because ${format} allows no more copies.`,
    deckIsFull: (deck: string, format: string) =>
      `“${deck}” already has as many copies of these cards as ${format} allows.`,
    removed: (cards: string) => `Removed ${cards}`,
    imported: (cards: string) => `Imported ${cards}`,
    deckDeleted: (deck: string) => `Deleted “${deck}”`,
    pricesReachBack: (day: string) => `The price history now goes back to ${day}.`,
    pricesLoaded: 'Prices loaded.',
  },
  de: {
    serverStatus: (status) => `Der Server antwortet mit Status ${status}.`,
    serverUnreachable: 'Der Server antwortet nicht. Prüfe deine Internetverbindung.',
    computerUnreachable: 'Der Server antwortet nicht. Läuft die App noch im Terminal?',
    copyFailed: 'Der Browser hat das Kopieren verhindert.',
    fileTooLarge: 'Die Datei ist größer als 10 MB. Das ist wohl keine Kartenliste.',
    notATextFile: 'Das ist keine Textdatei. Exportiere deine Karten in der anderen App als CSV.',

    cardAdded: (card, copies) => `${card} liegt jetzt ${copies}× in deiner Sammlung.`,
    cardAddedTo: (card, copies, collection) => `${card} liegt jetzt ${copies}× in „${collection}“.`,
    addedTo: (cards, collection) => `${cards} zu „${collection}“ hinzugefügt`,
    added: (cards) => `${cards} hinzugefügt`,
    movedTo: (cards, collection) => `${cards} nach „${collection}“ verschoben`,
    copiedToDeck: (cards, deck) => `${cards} in „${deck}“ kopiert`,
    leftOut: (cards, format) => `${cards} weggelassen, weil ${format} nicht mehr Exemplare erlaubt.`,
    deckIsFull: (deck, format) => `In „${deck}“ sind schon so viele Exemplare dieser Karten, wie ${format} erlaubt.`,
    removed: (cards) => `${cards} entfernt`,
    imported: (cards) => `${cards} importiert`,
    deckDeleted: (deck) => `„${deck}“ gelöscht`,
    pricesReachBack: (day) => `Der Preisverlauf reicht jetzt bis zum ${day} zurück.`,
    pricesLoaded: 'Preise geladen.',
  },
})
