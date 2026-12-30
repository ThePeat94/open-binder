import { type Color, FORMAT_LABEL, type Format } from './api.ts'
import type { Locale } from './i18n.ts'

export const COLOR_LABEL: Record<Locale, Record<Color, string>> = {
  en: { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' },
  de: { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' },
}

const en = {
  invalidInput: 'This input is not valid.',
  unexpected: ({ isHosted }: { isHosted: boolean }) =>
    `That did not work. The details are in ${isHosted ? 'the log of the server' : 'the terminal'}.`,
  jobFailed: ({ details }: { details: string }) => `That did not work: ${details}`,
  foreignSite: 'Requests from other sites are not allowed.',
  notFound: 'Not found.',
  notConnected: 'This device is not connected.',
  wrongKey: 'This key is not correct.',

  unknownCard: 'Unknown card.',
  collectionExists: ({ name }: { name: string }) => `There is already a collection “${name}”.`,
  collectionGone: 'This collection no longer exists.',
  unsortedIsFixed: 'The place for unsorted cards stays as it is.',
  entryGone: 'These cards are no longer in your collection.',
  tagGone: 'This tag no longer exists.',
  deckGone: 'This deck no longer exists.',
  notEnoughInDeck: ({ card }: { card: string }) => `The deck no longer has that many copies of “${card}”.`,

  noKnownCardInText: 'There is no known card in this text.',
  noKnownCardInFile:
    'There is no known card in it. The app reads CSV files with a column “Name” or “Scryfall ID” and lists with one card per line.',
  quantityIsZero: 'The quantity is 0.',
  invalidQuantity: 'The quantity is not a number from 1 to 9999.',
  isProxy: 'This is a proxy.',
  otherName: ({ card }: { card: string }) => `Unknown name. By set and number this is “${card}”.`,
  otherPrinting: ({ printing }: { printing: string }) => `Printing ${printing} not found, so another one was chosen.`,

  serviceUnreachable: ({ service }: { service: string }) =>
    `${service} cannot be reached. Check the internet connection.`,
  serviceStatus: ({ service, status }: { service: string; status: number }) => `${service} answers with ${status}.`,
  emptyDownload: ({ service }: { service: string }) => `The download from ${service} was empty.`,
  noDownloadLink: 'Scryfall does not offer a download of the card data.',
  incompleteCards: ({ cards }: { cards: number }) =>
    `The new card data is incomplete (${cards} cards). The previous data stays.`,
  loadCardsFirst: 'Load all cards first.',
  updateCardsFirst: 'Update the card data once first.',
  noEuroPrices: 'MTGJSON does not offer Cardmarket prices in euros.',
  incompletePrices: 'The price file from MTGJSON is incomplete.',
  unknownCardList: 'The card list from MTGJSON has an unknown format.',
  picturesUnreachable: 'The pictures cannot be loaded at the moment. Check the internet connection.',

  deckTooSmall: ({ missing }: { missing: number }) =>
    `The deck needs ${missing} more ${missing === 1 ? 'card' : 'cards'}.`,
  deckTooLarge: ({ extra }: { extra: number }) => `The deck has ${extra} ${extra === 1 ? 'card' : 'cards'} too many.`,
  sideboardTooLarge: ({ cards, limit }: { cards: number; limit: number }) =>
    `The sideboard has ${cards} cards, but only ${limit} are allowed.`,
  onlyCompanion: 'The sideboard may only hold a single companion here.',
  tooManyCopies: ({ card, copies, limit, isRestricted }: Copies) =>
    `“${card}” is in the deck ${copies} times, but only ${limit} ${limit === 1 ? 'is' : 'are'} allowed${isRestricted ? ' (restricted)' : ''}.`,
  banned: ({ card, format }: InFormat) => `“${card}” is banned in ${FORMAT_LABEL[format]}.`,
  notLegal: ({ card, format }: InFormat) => `“${card}” is not legal in ${FORMAT_LABEL[format]}.`,
  legalInOtherPrinting: ({ card, format }: InFormat) =>
    `“${card}” is only legal in other printings in ${FORMAT_LABEL[format]}.`,
  noCommander: 'The deck needs a commander.',
  tooManyCommanders: 'Two commanders are allowed at most.',
  cannotLead: ({ card }: { card: string }) => `“${card}” cannot be a commander.`,
  cannotLeadInFormat: ({ card, format }: InFormat) => `“${card}” cannot be a commander in ${FORMAT_LABEL[format]}.`,
  cannotPair: ({ first, second }: { first: string; second: string }) =>
    `“${first}” and “${second}” cannot be commanders together.`,
  cannotBeOathbreaker: ({ card }: { card: string }) => `“${card}” can be neither Oathbreaker nor signature spell.`,
  noOathbreaker: 'The deck needs a planeswalker as Oathbreaker.',
  tooManyOathbreakers: 'Two Oathbreakers are allowed at most.',
  noSignatureSpell: 'The deck needs an instant or a sorcery as signature spell.',
  tooManySignatureSpells: 'Every Oathbreaker has only one signature spell.',
  outsideIdentity: ({ card, leader, colors }: { card: string; leader: string; colors: Color[] }) =>
    `“${card}” does not fit the color identity of the ${leader}: ${listColors('en', colors)}.`,

  unknownField: ({ key }: { key: string }) => `“${key}” is not a search field.`,
  missingField: ({ key }: { key: string }) => `“${key}” is not available here yet, only on Scryfall.`,
  notAColor: ({ value }: Typed) => `“${value}” is not a color. Use w, u, b, r, g, c or m.`,
  notAManaCost: ({ value }: Typed) => `“${value}” is not a mana cost. Write it like 2WW or {2}{W/U}.`,
  notADevotion: ({ value }: Typed) => `“${value}” is not a devotion. Write it like UU or {U/B}{U/B}.`,
  notAManaValue: ({ value }: Typed) => `“${value}” is not a mana value.`,
  notANumber: ({ value }: Typed) => `“${value}” is not a number.`,
  notADate: ({ value }: Typed) => `“${value}” is not a date. Write it like 2025 or 2025-08-01.`,
  notARarity: ({ value }: Typed) => `“${value}” is not a rarity.`,
  notAFormat: ({ value }: Typed) => `“${value}” is not a format.`,
  notAQuantity: ({ value }: Typed) => `“${value}” is not a quantity.`,
  collectionsAreCol: ({ value }: Typed) =>
    `“${value}” is not a set or a rarity. For your collections, use “col:” instead of “in:”.`,
  loneBracket: 'There is no “(” for this “)”.',
  tooManyTerms: 'This search has too many parts or brackets.',
  notAnIs: ({ value }: Typed) =>
    `“is:${value}” is not available here. Possible are owned, foil, nonfoil, etched, permanent, spell and historic.`,
  onlyEquals: ({ key }: { key: string }) => `“${key}” only works with “:” or “=”.`,
  onlyIncludeExtras: 'Only include:extras is possible.',
}

type Copies = { card: string; copies: number; limit: number; isRestricted: boolean }
type InFormat = { card: string; format: Format }
type Typed = { value: string }
type Catalog = typeof en

const de: Catalog = {
  invalidInput: 'Die Eingabe ist ungültig.',
  unexpected: ({ isHosted }) =>
    `Das hat nicht geklappt. Details stehen ${isHosted ? 'im Protokoll des Servers' : 'im Terminal'}.`,
  jobFailed: ({ details }) => `Das hat nicht geklappt: ${details}`,
  foreignSite: 'Anfragen von fremden Seiten sind nicht erlaubt.',
  notFound: 'Nicht gefunden.',
  notConnected: 'Dieses Gerät ist nicht verbunden.',
  wrongKey: 'Dieser Schlüssel stimmt nicht.',

  unknownCard: 'Unbekannte Karte.',
  collectionExists: ({ name }) => `Es gibt schon eine Kollektion „${name}“.`,
  collectionGone: 'Diese Kollektion gibt es nicht mehr.',
  unsortedIsFixed: 'Der Platz für Karten ohne Kollektion bleibt, wie er ist.',
  entryGone: 'Diese Karten sind nicht mehr in deiner Sammlung.',
  tagGone: 'Dieses Tag gibt es nicht mehr.',
  deckGone: 'Dieses Deck gibt es nicht mehr.',
  notEnoughInDeck: ({ card }) => `„${card}“ ist nicht mehr so oft im Deck.`,

  noKnownCardInText: 'In diesem Text steht keine bekannte Karte.',
  noKnownCardInFile:
    'Darin steht keine bekannte Karte. Die App liest CSV-Dateien mit einer Spalte „Name“ oder „Scryfall ID“ und Listen mit einer Karte pro Zeile.',
  quantityIsZero: 'Die Anzahl ist 0.',
  invalidQuantity: 'Die Anzahl ist keine Zahl von 1 bis 9999.',
  isProxy: 'Das ist ein Proxy.',
  otherName: ({ card }) => `Name unbekannt, nach Set und Nummer ist es „${card}“.`,
  otherPrinting: ({ printing }) => `Druck ${printing} nicht gefunden, einen anderen gewählt.`,

  serviceUnreachable: ({ service }) => `${service} ist nicht erreichbar. Prüfe die Internetverbindung.`,
  serviceStatus: ({ service, status }) => `${service} antwortet mit ${status}.`,
  emptyDownload: ({ service }) => `Der Download von ${service} war leer.`,
  noDownloadLink: 'Scryfall liefert keinen Download-Link für die Kartendaten.',
  incompleteCards: ({ cards }) =>
    `Die neuen Kartendaten sind unvollständig (${cards} Karten). Die bisherigen bleiben erhalten.`,
  loadCardsFirst: 'Lade zuerst alle Karten.',
  updateCardsFirst: 'Aktualisiere zuerst einmal die Kartendaten.',
  noEuroPrices: 'MTGJSON liefert keine Cardmarket-Preise in Euro.',
  incompletePrices: 'Die Preisdatei von MTGJSON ist unvollständig.',
  unknownCardList: 'Die Kartenliste von MTGJSON hat ein unbekanntes Format.',
  picturesUnreachable: 'Die Bilder lassen sich gerade nicht laden. Prüfe die Internetverbindung.',

  deckTooSmall: ({ missing }) => `Das Deck braucht noch ${missing} ${missing === 1 ? 'Karte' : 'Karten'}.`,
  deckTooLarge: ({ extra }) => `Das Deck hat ${extra} ${extra === 1 ? 'Karte' : 'Karten'} zu viel.`,
  sideboardTooLarge: ({ cards, limit }) => `Das Sideboard hat ${cards} Karten, erlaubt sind ${limit}.`,
  onlyCompanion: 'Im Sideboard darf hier nur ein einzelner Gefährte (Companion) liegen.',
  tooManyCopies: ({ card, copies, limit, isRestricted }) =>
    `„${card}“ ist ${copies}-mal im Deck, erlaubt ${limit === 1 ? 'ist' : 'sind'} ${limit}${isRestricted ? ' (beschränkt)' : ''}.`,
  banned: ({ card, format }) => `„${card}“ ist in ${FORMAT_LABEL[format]} verboten.`,
  notLegal: ({ card, format }) => `„${card}“ ist in ${FORMAT_LABEL[format]} nicht erlaubt.`,
  legalInOtherPrinting: ({ card, format }) =>
    `„${card}“ ist in ${FORMAT_LABEL[format]} nur in anderen Drucken erlaubt.`,
  noCommander: 'Es fehlt ein Commander.',
  tooManyCommanders: 'Es sind höchstens zwei Commander erlaubt.',
  cannotLead: ({ card }) => `„${card}“ kann kein Commander sein.`,
  cannotLeadInFormat: ({ card, format }) => `„${card}“ kann in ${FORMAT_LABEL[format]} kein Commander sein.`,
  cannotPair: ({ first, second }) => `„${first}“ und „${second}“ dürfen nicht zusammen Commander sein.`,
  cannotBeOathbreaker: ({ card }) => `„${card}“ kann weder Oathbreaker noch Signature Spell sein.`,
  noOathbreaker: 'Es fehlt ein Planeswalker als Oathbreaker.',
  tooManyOathbreakers: 'Es sind höchstens zwei Oathbreaker erlaubt.',
  noSignatureSpell: 'Es fehlt ein Spontanzauber oder eine Hexerei als Signature Spell.',
  tooManySignatureSpells: 'Jeder Oathbreaker hat nur einen Signature Spell.',
  outsideIdentity: ({ card, leader, colors }) =>
    `„${card}“ passt nicht zur Farbidentität des ${leader}s: ${listColors('de', colors)}.`,

  unknownField: ({ key }) => `„${key}“ ist kein Suchfeld.`,
  missingField: ({ key }) => `„${key}“ gibt es hier noch nicht, nur bei Scryfall.`,
  notAColor: ({ value }) => `„${value}“ ist keine Farbe. Nutze w, u, b, r, g, c oder m.`,
  notAManaCost: ({ value }) => `„${value}“ sind keine Manakosten. Schreib sie wie 2WW oder {2}{W/U}.`,
  notADevotion: ({ value }) => `„${value}“ ist keine Hingabe. Schreib sie wie UU oder {U/B}{U/B}.`,
  notAManaValue: ({ value }) => `„${value}“ ist kein Manawert.`,
  notANumber: ({ value }) => `„${value}“ ist keine Zahl.`,
  notADate: ({ value }) => `„${value}“ ist kein Datum. Schreib es wie 2025 oder 2025-08-01.`,
  notARarity: ({ value }) => `„${value}“ ist keine Seltenheit.`,
  notAFormat: ({ value }) => `„${value}“ ist kein Format.`,
  notAQuantity: ({ value }) => `„${value}“ ist keine Anzahl.`,
  collectionsAreCol: ({ value }) =>
    `„${value}“ ist kein Set und keine Seltenheit. Für deine Kollektionen nimm „col:“ statt „in:“.`,
  loneBracket: 'Zu dieser „)“ fehlt die „(“.',
  tooManyTerms: 'Diese Suche hat zu viele Teile oder Klammern.',
  notAnIs: ({ value }) =>
    `„is:${value}“ gibt es hier nicht. Möglich sind owned, foil, nonfoil, etched, permanent, spell und historic.`,
  onlyEquals: ({ key }) => `„${key}“ geht nur mit „:“ oder „=“.`,
  onlyIncludeExtras: 'Möglich ist nur include:extras.',
}

const listColors = (locale: Locale, colors: Color[]) => colors.map((color) => COLOR_LABEL[locale][color]).join(', ')

const CATALOGS: Record<Locale, Catalog> = { en, de }

type Values<Text> = Text extends (values: infer V) => string ? V : unknown

/** What the server and the search text have to say, without a language. The interface turns it into text. */
export type Message = { [Id in keyof Catalog]: { id: Id } & Values<Catalog[Id]> }[keyof Catalog]

export function textIn(locale: Locale, message: Message): string {
  const text = CATALOGS[locale][message.id] as string | ((values: Message) => string) | undefined
  // A page that has been open since before an update may not know the message yet.
  if (text === undefined) return message.id
  return typeof text === 'function' ? text(message) : text
}
