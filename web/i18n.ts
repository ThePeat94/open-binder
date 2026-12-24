import type { Locale } from '../shared/i18n.ts'
import { type Message, textIn } from '../shared/messages.ts'

export const locale: Locale = 'de'

/** The text of something that the server or the rules have to say. */
export const textOf = (message: Message) => textIn(locale, message)
