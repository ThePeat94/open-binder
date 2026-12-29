export const LOCALES = ['en', 'de'] as const
/** The language of the interface. The one printed on a card is a `Language`. */
export type Locale = (typeof LOCALES)[number]
