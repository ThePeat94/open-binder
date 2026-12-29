import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    welcome: 'Welcome to Deck Tracker',
    whatHappens:
      'To find and scan cards, the app needs the data of all Magic cards once. It comes from Scryfall and is then stored here. Only the card pictures are still loaded from there.',
    loading: 'Loading cards',
    loadingPercent: (percent: string) => `Loading cards: ${percent}`,
    loadAll: 'Load all cards',
  },
  de: {
    welcome: 'Willkommen bei Deck Tracker',
    whatHappens:
      'Damit du Karten suchen und scannen kannst, braucht die App einmal die Daten aller Magic-Karten. Sie kommen von Scryfall und bleiben danach hier gespeichert. Nur die Kartenbilder werden weiter von dort geladen.',
    loading: 'Karten werden geladen',
    loadingPercent: (percent) => `Karten werden geladen: ${percent}`,
    loadAll: 'Alle Karten laden',
  },
})
