import { defineMessages } from '../../i18n.ts'

export const t = defineMessages({
  en: {
    sets: 'Sets',
    searchSets: 'Search sets',
    nameOrCode: 'Name or code',
    whichSets: 'Which sets',
    started: 'Started',
    all: 'All',
    noSetFound: 'No sets found.',

    backToSets: 'Back to all sets',
    showCards: 'Show cards',
    owned: 'Owned',
    missing: 'Missing',
    noneOwned: 'You have no cards from this set yet.',
    noneMissing: 'You have every card in this set.',
    add: (card: string) => `Add ${card}`,
    progress: (owned: number, cards: number) => `${owned} of ${cards}`,
  },
  de: {
    sets: 'Sets',
    searchSets: 'Set suchen',
    nameOrCode: 'Name oder Kürzel',
    whichSets: 'Welche Sets',
    started: 'Angefangen',
    all: 'Alle',
    noSetFound: 'Kein Set gefunden.',

    backToSets: 'Zu allen Sets',
    showCards: 'Karten zeigen',
    owned: 'Hab ich',
    missing: 'Fehlt mir',
    noneOwned: 'Aus diesem Set hast du noch keine Karte.',
    noneMissing: 'Hier fehlt dir keine Karte mehr.',
    add: (card) => `${card} hinzufügen`,
    progress: (owned, cards) => `${owned} von ${cards}`,
  },
})
