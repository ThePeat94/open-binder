import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    settings: 'Settings',
    back: 'Back to the start page',

    appearance: 'Appearance',
    language: 'Language',
    design: 'Design',
    designs: { auto: 'Like the device', light: 'Light', dark: 'Dark' },

    decks: 'Decks',
    compare: 'Compare decks with your collection',
    compareHint: 'Shows which cards of a deck you own, which are missing and which are in another deck.',

    cardData: 'Cards and prices',
    allCards: 'Card database',
    printings: (count: string, day: string) => `${count} printings, prices from ${day}`,
    noCardData: 'Not loaded yet',
    updating: (percent: string) => `Updating: ${percent}`,
    update: 'Update now',
    everyDay: 'The app also updates them by itself once a day.',
    oldPrices: 'Older prices',
    pricesSince: (day: string) => `The price history starts on ${day}.`,
    noOldPrices: 'The price history starts with the first update.',
    scanner: 'Scanner',
    knownPictures: (known: string, all: string) => `Knows ${known} of ${all} card pictures`,
    readingPictures: (known: string, all: string) => `Reads the card pictures: ${known} of ${all}`,
    readPictures: 'Read the rest',

    app: 'App',
    onYourPhone: 'As an app on your phone or computer',
    isInstalled: 'Installed',
    install: 'Install',
    helpTitle: 'Help',
    helpHint: 'Search fields, scanning tips and keyboard shortcuts',
    showHelp: 'Open',

    about: 'About this app',
    source: 'Card data, prices and pictures come from Scryfall, older prices from MTGJSON.',
    legal:
      'Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.',
    licenses: 'Licenses of the software used',
  },
  de: {
    settings: 'Einstellungen',
    back: 'Zurück zur Startseite',

    appearance: 'Aussehen',
    language: 'Sprache',
    design: 'Design',
    designs: { auto: 'Wie das Gerät', light: 'Hell', dark: 'Dunkel' },

    decks: 'Decks',
    compare: 'Decks mit deiner Sammlung vergleichen',
    compareHint: 'Zeigt, welche Karten eines Decks du hast, welche fehlen und welche in einem anderen Deck stecken.',

    cardData: 'Karten und Preise',
    allCards: 'Kartendatenbank',
    printings: (count, day) => `${count} Drucke, Preise vom ${day}`,
    noCardData: 'Noch nicht geladen',
    updating: (percent) => `Wird aktualisiert: ${percent}`,
    update: 'Jetzt aktualisieren',
    everyDay: 'Einmal am Tag aktualisiert die App sie auch von selbst.',
    oldPrices: 'Ältere Preise',
    pricesSince: (day) => `Der Preisverlauf beginnt am ${day}.`,
    noOldPrices: 'Der Preisverlauf beginnt mit dem ersten Update.',
    scanner: 'Scanner',
    knownPictures: (known, all) => `Kennt ${known} von ${all} Kartenbildern`,
    readingPictures: (known, all) => `Liest die Kartenbilder ein: ${known} von ${all}`,
    readPictures: 'Rest einlesen',

    app: 'App',
    onYourPhone: 'Als App auf dem Handy oder Rechner',
    isInstalled: 'Installiert',
    install: 'Installieren',
    helpTitle: 'Hilfe',
    helpHint: 'Suchfelder, Tipps zum Scannen und Tastenkürzel',
    showHelp: 'Öffnen',

    about: 'Über diese App',
    source: 'Kartendaten, Preise und Bilder kommen von Scryfall, ältere Preise von MTGJSON.',
    legal:
      'Inoffizieller Fan-Inhalt nach der Fan Content Policy, nicht von Wizards of the Coast genehmigt oder unterstützt. Teile der Materialien sind Eigentum von Wizards of the Coast. © Wizards of the Coast LLC.',
    licenses: 'Lizenzen der verwendeten Software',
  },
})
