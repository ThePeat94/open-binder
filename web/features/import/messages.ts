import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    noCards: 'The card database is still empty',
    whatHappens:
      'Download all Magic cards from Scryfall once. After that, the search works without Scryfall. Only the card pictures still come from there.',
    loading: 'Loading cards',
    loadingPercent: (percent: string) => `Loading cards: ${percent}`,
    loadAll: 'Load all cards',
  },
  de: {
    noCards: 'Die Kartendatenbank ist noch leer',
    whatHappens:
      'Lade einmal alle Magic-Karten von Scryfall herunter. Danach geht die Suche ohne Scryfall, nur die Kartenbilder kommen weiter von dort.',
    loading: 'Karten werden geladen',
    loadingPercent: (percent) => `Karten werden geladen: ${percent}`,
    loadAll: 'Alle Karten laden',
  },
})
