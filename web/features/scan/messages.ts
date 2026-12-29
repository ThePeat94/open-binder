import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    scan: 'Scan',
    camera: 'Camera',
    closeScanner: 'Close scanner',
    light: 'Light',
    lightFailed: 'The light cannot be switched.',
    choosePhotos: 'Choose photos',
    chooseKind: 'Choose language and condition',
    chosenKind: (kind: string) => `${kind}. Choose language and condition`,
    finish: 'Finish',
    tips: 'Tips for scanning',
    hint: 'Put a card in front of the camera. It can lie anywhere in the image.',

    zoom: 'Zoom',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetZoom: (zoom: string) => `Zoom ${zoom}, back to 1×`,

    scannedCards: 'Scanned cards',
    showList: (cards: string) => `${cards} scanned. Show the list`,
    closeList: 'Close list',
    emptyList: 'The cards you scan show up here.',
    emptyListFor: (collection: string) =>
      `The cards you scan show up here. When you are done, you can add all of them to “${collection}”.`,
    clearList: 'Clear list',
    listCleared: 'Cleared the list. The cards stay in “All cards”.',
    addToCollection: 'Add to a collection',
    addTo: (collection: string) => `Add to “${collection}”`,
    addToOther: 'Choose another collection',
    undo: 'Undo',

    whichCard: 'Which card is this?',
    unsure: 'Unsure about a card',
    questionsLeft: (count: number) => `${count} left`,
    noneOfThese: 'None of these',

    printingsOf: (card: string) => `Printings of ${card}`,
    otherPrinting: 'Other printing',
    printingGuessed: 'Printing guessed:',
    checkPrinting: (card: string) => `Printing guessed: check ${card}`,
    isItThisPrinting: 'Printing?',

    noCardInPhoto: (count: number) =>
      `No card found in ${count === 1 ? 'the photo' : `${count} photos`}. Take photos straight from above, without reflections.`,
    unreadablePhotos: (count: number) =>
      `${count === 1 ? 'One file' : `${count} files`} could not be opened as a photo.`,
    recognitionFailed: 'The image recognition does not start.',

    photosInstead: 'Photos work as well. Take them from above, with one card in each.',
    dropPhotos: 'You can also drop them here.',
    retryCamera: 'Try the camera again',
    problems: {
      insecure: {
        title: 'The camera only works over a secure connection',
        text: 'Start the app on your computer with “npm run phone” and open the link from the QR code on your phone.',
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
    choosePhotos: 'Fotos auswählen',
    chooseKind: 'Sprache und Zustand wählen',
    chosenKind: (kind) => `${kind}. Sprache und Zustand wählen`,
    finish: 'Ausführung',
    tips: 'Tipps zum Scannen',
    hint: 'Leg eine Karte vor die Kamera. Wo sie im Bild liegt, ist egal.',

    zoom: 'Zoom',
    zoomIn: 'Größer',
    zoomOut: 'Kleiner',
    resetZoom: (zoom) => `Zoom ${zoom}, zurück auf 1×`,

    scannedCards: 'Gescannte Karten',
    showList: (cards) => `${cards} gescannt. Liste anzeigen`,
    closeList: 'Liste schließen',
    emptyList: 'Hier stehen die Karten, die du gescannt hast.',
    emptyListFor: (collection) =>
      `Hier stehen die Karten, die du gescannt hast. Zum Schluss kannst du sie alle zu „${collection}“ hinzufügen.`,
    clearList: 'Liste leeren',
    listCleared: 'Liste geleert, die Karten bleiben in „Alle Karten“',
    addToCollection: 'Zu Kollektion hinzufügen',
    addTo: (collection) => `Zu „${collection}“ hinzufügen`,
    addToOther: 'Andere Kollektion wählen',
    undo: 'Rückgängig',

    whichCard: 'Welche Karte ist das?',
    unsure: 'Unsicher erkannt',
    questionsLeft: (count) => `Noch ${count} offen`,
    noneOfThese: 'Keine davon',

    printingsOf: (card) => `Drucke von ${card}`,
    otherPrinting: 'Anderer Druck',
    printingGuessed: 'Druck geraten:',
    checkPrinting: (card) => `Druck geraten: ${card} prüfen`,
    isItThisPrinting: 'Druck?',

    noCardInPhoto: (count) =>
      `Auf ${count === 1 ? 'dem Foto' : `${count} Fotos`} ist keine Karte zu erkennen. Fotografiere gerade von oben, ohne Spiegelung.`,
    unreadablePhotos: (count) =>
      `${count === 1 ? 'Eine Datei lässt' : `${count} Dateien lassen`} sich nicht als Foto öffnen.`,
    recognitionFailed: 'Die Bilderkennung lässt sich nicht starten.',

    photosInstead: 'Mit Fotos geht es auch. Fotografiere von oben, eine Karte pro Bild.',
    dropPhotos: 'Du kannst sie auch hier hineinziehen.',
    retryCamera: 'Kamera noch einmal versuchen',
    problems: {
      insecure: {
        title: 'Die Kamera geht nur über eine gesicherte Verbindung',
        text: 'Starte die App auf dem Rechner mit „npm run phone“ und öffne auf dem Handy den Link aus dem QR-Code.',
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
