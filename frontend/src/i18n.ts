import { LOCALES, type Locale } from './shared/i18n.ts'
import { type Message, textIn } from './shared/messages.ts'

const KEY = 'locale'

export const LOCALE_NAME: Record<Locale, string> = { en: 'English', de: 'Deutsch' }

function readLocale(): string | null | undefined {
  try {
    return globalThis.localStorage?.getItem(KEY)
  } catch {
    // Some browsers can forbid pages to store anything.
    return null
  }
}

export const locale: Locale = LOCALES.find((candidate) => candidate === readLocale()) ?? 'en'

/** Loads the page again, so a text can be read once and never has to change. */
export function setLocale(next: Locale): void {
  localStorage.setItem(KEY, next)
  location.reload()
}

/** Keeps both languages side by side. The compiler reports a text that one of them lacks. */
export const defineMessages = <Messages>(messages: { en: Messages; de: NoInfer<Messages> }): Messages =>
  messages[locale]

/** The text of something that the server or the rules have to say. */
export const textOf = (message: Message) => textIn(locale, message)
