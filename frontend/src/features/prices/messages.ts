import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    priceHistory: 'Price history',
    priceHistoryOf: (card: string) => `Price history of ${card}`,
    noEtchedPrice: 'Scryfall has no euro price for etched foils.',
    daysWithoutData: 'Days without data',
    noPrice: 'no price',
    firstDay: (day: string) =>
      `So far only the prices from ${day} are stored. The curve starts with the next price update, usually tomorrow.`,

    valueOverTime: 'Value over time',
    value: 'Value',
    curveOfAll:
      'The curve shows what the cards you have today would have cost in the past. It does not show what you bought or sold.',
    curveOfCollection:
      'The curve shows what the cards now in this collection would have cost in the past. It does not show what you bought or sold.',
    unpriced: (count: number, cards: string) =>
      `${cards} ${count === 1 ? 'does' : 'do'} not count towards the value because Scryfall has no euro price for ${count === 1 ? 'it' : 'them'}. This is always the case for etched foils.`,

    biggestChanges: 'Biggest price changes',
    period: 'Period',
    days: (count: number) => `${count} days`,
    sortBy: 'Sort by',
    percent: 'Percent',
    euros: 'Euros',
    comparedDays: (from: string, to: string) =>
      `Price per card on ${from} and on ${to}, without cards that were below €1 both times.`,
    noChanges: 'No price has changed in this period.',
    gains: 'Up',
    losses: 'Down',
    noCards: 'No cards',
    priceNow: (now: string, before: string) => `${now}, was ${before}`,

    loadPrices: 'Load prices of the last 90 days',
    loadPricesHint:
      'Optional: Cardmarket prices from MTGJSON, a one-time download of about 150 MB. Without them, the price history grows by itself day by day.',
    loadingPrices: 'Loading prices',
    pricesLoading: (percent: string) => `Loading prices: ${percent}. You can keep using the app in the meantime.`,
  },
  de: {
    priceHistory: 'Preisverlauf',
    priceHistoryOf: (card) => `Preisverlauf von ${card}`,
    noEtchedPrice: 'Für Etched Foil liefert Scryfall keinen Euro-Preis.',
    daysWithoutData: 'Tage ohne Daten',
    noPrice: 'kein Preis',
    firstDay: (day) =>
      `Bisher sind nur die Preise vom ${day} gespeichert. Die Kurve beginnt mit dem nächsten Preis-Update, meistens morgen.`,

    valueOverTime: 'Wertverlauf',
    value: 'Wert',
    curveOfAll:
      'Die Kurve zeigt, was deine heutigen Karten früher gekostet hätten. Käufe und Verkäufe zeigt sie nicht.',
    curveOfCollection:
      'Die Kurve zeigt, was die heutigen Karten hier früher gekostet hätten. Käufe und Verkäufe zeigt sie nicht.',
    unpriced: (count, cards) =>
      `${cards} ${count === 1 ? 'zählt' : 'zählen'} beim Wert nicht mit, weil Scryfall dafür keinen Euro-Preis hat. Bei Etched Foils ist das immer so.`,

    biggestChanges: 'Größte Preisänderungen',
    period: 'Zeitraum',
    days: (count) => `${count} Tage`,
    sortBy: 'Sortieren nach',
    percent: 'Prozent',
    euros: 'Euro',
    comparedDays: (from, to) => `Preis pro Karte am ${from} und am ${to}, ohne Karten, die beide Male unter 1 € lagen.`,
    noChanges: 'In dieser Zeit hat sich kein Preis verändert.',
    gains: 'Gestiegen',
    losses: 'Gefallen',
    noCards: 'Keine Karte',
    priceNow: (now, before) => `${now}, vorher ${before}`,

    loadPrices: 'Preise der letzten 90 Tage laden',
    loadPricesHint:
      'Optional: Cardmarket-Preise von MTGJSON, einmalig rund 150 MB. Ohne sie wächst der Preisverlauf Tag für Tag von selbst.',
    loadingPrices: 'Preise werden geladen',
    pricesLoading: (percent) => `Preise werden geladen: ${percent}. Du kannst die App so lange weiter benutzen.`,
  },
})
