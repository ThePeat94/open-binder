import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    scan: 'Scan',
    camera: 'Camera',
    closeScanner: 'Close scanner',
    light: 'Light',
    lightFailed: 'The light cannot be switched.',
    sounds: 'Sounds',
    chooseKind: 'Choose language and condition',
    tips: 'Tips for scanning',
    hint: 'Put a card anywhere in front of the camera.',
    scanAgain: 'Scan again',
    scanningAgain: 'Scanning again …',

    scannedCards: 'Scanned cards',
    showList: (cards: string) => `${cards} scanned. Show the list`,
    closeList: 'Close list',
    emptyList: 'The cards you scan show up here.',
    emptyListFor: (collection: string) =>
      `The cards you scan show up here. When you are done, you can add all of them to “${collection}”.`,
    notAddedYet: 'These cards are in no collection yet.',
    notStored: 'This browser does not let the app store anything, so your list is gone when you close the page.',
    noSpace:
      'This device has no space left for more scanned cards, so the last change does not count. Add the cards to a collection first.',
    onTheWay: (cards: string, collection: string) => `${cards} on the way to “${collection}” …`,
    onTheWayBack: (cards: string, collection: string) => `Taking ${cards} out of “${collection}” …`,
    hasItArrived: (cards: string, collection: string) => `It is not known whether ${cards} arrived in “${collection}”.`,
    isItUndone: (cards: string, collection: string) =>
      `It is not known whether undoing took ${cards} out of “${collection}”.`,
    tryAgainHere: 'You can safely try again: no card counts twice.',
    tryAgainInList: 'You can safely try again in the list of scanned cards: no card counts twice.',
    tryAgain: 'Try again',
    backInList: 'The cards are in the list again.',
    discardAll: 'Discard all',
    discarded: (cards: string) => `Discarded ${cards}`,
    addToCollection: 'Add to a collection',
    addTo: (collection: string) => `Add to “${collection}”`,
    addToOther: 'Choose another collection',
    undo: 'Undo',

    cardsBefore: 'Cards before that',
    languageOf: (card: string) => `Language of ${card}`,
    otherLanguage: (card: string) => `Other language for ${card}`,
    finishOf: (card: string) => `Finish of ${card}`,
    change: (kind: string, card: string) => `${kind}: change ${card}`,
    howManyToChange: 'How many should change?',

    whichCard: 'Which card is this?',
    unsure: 'Unsure about a card',
    questionsLeft: (count: number) => `${count} left`,
    noneOfThese: 'None of these',

    printingsOf: (card: string) => `Printings of ${card}`,
    otherPrinting: 'Other printing',
    readingNumber: 'Reading the number …',
    checkPrinting: (card: string) => `Number not readable: check ${card}`,
    isItThisPrinting: 'Printing?',

    recognitionFailed: 'The image recognition does not start.',

    retryCamera: 'Try the camera again',
    findInstead: 'Find cards by name',
    problems: {
      insecure: {
        title: 'The camera only works over a secure connection',
        text: 'Start the app on your computer with “make phone” and open the link from the QR code on your phone.',
      },
      denied: {
        title: 'The browser is not allowed to use the camera',
        text: 'Allow the camera in the settings for this page, usually with the icon next to the address.',
      },
      missing: { title: 'No camera found', text: 'Connect one or use the app on your phone.' },
      failed: {
        title: 'The camera does not respond',
        text: 'Another app may be using it right now. Close that app and try again.',
      },
    },

    cardDataFirst: 'Load the card data first',
    whyCardData: 'To recognize cards, the app needs the list of all Magic cards. It comes from Scryfall.',
    whyUpdate:
      'Your card data does not say yet which picture belongs to which card. An update adds that. Your collection stays as it is.',
    loadCardData: 'Load card data',
    loadingCards: 'Loading cards',
    cardsLoading: (percent: string) => `Loading cards: ${percent}`,

    readPicturesOnce: 'Read the card pictures once',
    whyPictures: (pictures: string) =>
      `To recognize a card, the app compares your camera image with all ${pictures} card pictures. For that, it loads every picture from Scryfall once and stores a short fingerprint of it.`,
    onlyOnce: 'This happens only once. Later, only the pictures of new cards are added.',
    readPictures: 'Read card pictures',
    continueReading: 'Continue reading',
    readingPictures: 'Reading card pictures',
    picturesRead: (done: string, all: string) =>
      `${done} of ${all} pictures read. You can leave this page: it continues in the background, even after a restart.`,
    stillReading: (percent: string) => `Still reading card pictures: ${percent}`,
    scanNow: 'Start scanning now',
    scanNowHint: 'New cards come first. Cards whose picture is still missing are not recognized.',
  },
  de: {
    scan: 'Scannen',
    camera: 'Kamera',
    closeScanner: 'Scanner schließen',
    light: 'Licht',
    lightFailed: 'Das Licht lässt sich nicht schalten.',
    sounds: 'Töne',
    chooseKind: 'Sprache und Zustand wählen',
    tips: 'Tipps zum Scannen',
    hint: 'Leg eine Karte irgendwo vor die Kamera.',
    scanAgain: 'Noch einmal scannen',
    scanningAgain: 'Wird noch einmal gescannt …',

    scannedCards: 'Gescannte Karten',
    showList: (cards) => `${cards} gescannt. Liste anzeigen`,
    closeList: 'Liste schließen',
    emptyList: 'Hier stehen die Karten, die du gescannt hast.',
    emptyListFor: (collection) =>
      `Hier stehen die Karten, die du gescannt hast. Zum Schluss kannst du sie alle zu „${collection}“ hinzufügen.`,
    notAddedYet: 'Diese Karten sind noch in keiner Kollektion.',
    notStored:
      'Dieser Browser lässt die App nichts speichern. Deine Liste ist deshalb weg, sobald du die Seite schließt.',
    noSpace:
      'Auf diesem Gerät ist kein Platz mehr für weitere gescannte Karten, die letzte Änderung zählt deshalb nicht. Füge die Karten zuerst zu einer Kollektion hinzu.',
    onTheWay: (cards, collection) => `${cards} auf dem Weg nach „${collection}“ …`,
    onTheWayBack: (cards, collection) => `${cards} auf dem Weg zurück aus „${collection}“ …`,
    hasItArrived: (cards, collection) =>
      `Es ist nicht bekannt, ob „${collection}“ die neuen Karten schon hat (${cards}).`,
    isItUndone: (cards, collection) => `Es ist nicht bekannt, ob „${collection}“ die Karten noch hat (${cards}).`,
    tryAgainHere: 'Versuch es ruhig noch einmal: Keine Karte zählt doppelt.',
    tryAgainInList: 'Versuch es in der Liste der gescannten Karten ruhig noch einmal: Keine Karte zählt doppelt.',
    tryAgain: 'Noch einmal versuchen',
    backInList: 'Die Karten sind wieder in der Liste.',
    discardAll: 'Alle verwerfen',
    discarded: (cards) => `${cards} verworfen`,
    addToCollection: 'Zu Kollektion hinzufügen',
    addTo: (collection) => `Zu „${collection}“ hinzufügen`,
    addToOther: 'Andere Kollektion wählen',
    undo: 'Rückgängig',

    cardsBefore: 'Karten davor',
    languageOf: (card) => `Sprache von ${card}`,
    otherLanguage: (card) => `Andere Sprache für ${card}`,
    finishOf: (card) => `Ausführung von ${card}`,
    change: (kind, card) => `${kind}: ${card} ändern`,
    howManyToChange: 'Wie viele ändern?',

    whichCard: 'Welche Karte ist das?',
    unsure: 'Unsicher erkannt',
    questionsLeft: (count) => `Noch ${count} offen`,
    noneOfThese: 'Keine davon',

    printingsOf: (card) => `Drucke von ${card}`,
    otherPrinting: 'Anderer Druck',
    readingNumber: 'Nummer wird gelesen …',
    checkPrinting: (card) => `Nummer nicht lesbar: ${card} prüfen`,
    isItThisPrinting: 'Druck?',

    recognitionFailed: 'Die Bilderkennung lässt sich nicht starten.',

    retryCamera: 'Kamera noch einmal versuchen',
    findInstead: 'Karten nach Namen suchen',
    problems: {
      insecure: {
        title: 'Die Kamera geht nur über eine gesicherte Verbindung',
        text: 'Starte die App auf dem Rechner mit „make phone“ und öffne auf dem Handy den Link aus dem QR-Code.',
      },
      denied: {
        title: 'Der Browser darf die Kamera nicht benutzen',
        text: 'Erlaube die Kamera in den Einstellungen für diese Seite, meist über das Symbol neben der Adresse.',
      },
      missing: { title: 'Keine Kamera gefunden', text: 'Schließ eine an oder nimm die App auf dem Handy.' },
      failed: {
        title: 'Die Kamera antwortet nicht',
        text: 'Vielleicht benutzt sie gerade eine andere App. Schließ sie und versuch es noch einmal.',
      },
    },

    cardDataFirst: 'Zuerst die Kartendaten laden',
    whyCardData: 'Zum Erkennen braucht die App die Liste aller Magic-Karten. Sie kommt von Scryfall.',
    whyUpdate:
      'In deinen Kartendaten fehlt noch, welches Bild zu welcher Karte gehört. Ein Update holt das nach. Deine Sammlung bleibt, wie sie ist.',
    loadCardData: 'Kartendaten laden',
    loadingCards: 'Karten werden geladen',
    cardsLoading: (percent) => `Karten werden geladen: ${percent}`,

    readPicturesOnce: 'Einmal die Kartenbilder einlesen',
    whyPictures: (pictures) =>
      `Zum Erkennen vergleicht die App dein Kamerabild mit allen ${pictures} Kartenbildern. Dafür lädt sie jedes Bild einmal von Scryfall und speichert einen kurzen Fingerabdruck davon.`,
    onlyOnce: 'Das passiert nur dieses eine Mal. Später kommen nur die Bilder neuer Karten dazu.',
    readPictures: 'Kartenbilder einlesen',
    continueReading: 'Weiter einlesen',
    readingPictures: 'Kartenbilder werden eingelesen',
    picturesRead: (done, all) =>
      `${done} von ${all} eingelesen. Du kannst die Seite verlassen: Es läuft im Hintergrund weiter, auch nach einem Neustart.`,
    stillReading: (percent) => `Kartenbilder werden noch eingelesen: ${percent}`,
    scanNow: 'Schon mal scannen',
    scanNowHint: 'Neue Karten kommen zuerst dran. Karten, deren Bild noch fehlt, werden nicht erkannt.',
  },
})
