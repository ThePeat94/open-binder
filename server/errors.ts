import { type Message, textIn } from '../shared/messages.ts'

/** An error that the person using the app gets to read. */
export class UserError extends Error {
  readonly detail: Message
  readonly statusCode: number

  constructor(detail: Message, statusCode = 400) {
    super(textIn('en', detail))
    this.detail = detail
    this.statusCode = statusCode
  }
}
