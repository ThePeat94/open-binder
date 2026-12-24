import { randomInt, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { UserError } from './errors.ts'

const COOKIE = 'deck_tracker_key'
const ONE_YEAR = 60 * 60 * 24 * 365
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'
const KEY_LENGTH = 12
const MAX_FAILURES = 20
const FAILURE_WINDOW = 60_000
const PUBLIC_FILES = /^\/(manifest\.webmanifest|icon[\w-]*\.(svg|png)|deck-tracker\.crt)$/

export function createAccessKey(): string {
  return Array.from({ length: KEY_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
}

/** Deleting the file and restarting the server locks out every device. */
export function loadAccessKey(file: string): string {
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    writeFileSync(file, `${createAccessKey()}\n`, { mode: 0o600 })
  }
  return readFileSync(file, 'utf8').trim()
}

/** Lets only devices in that opened the link with the key once. */
export function requireAccessKey(app: FastifyInstance, accessKey: string, isHosted: boolean): void {
  let failures: number[] = []

  app.addHook('onRequest', async (request, reply) => {
    const url = new URL(request.url, 'https://localhost')
    if (PUBLIC_FILES.test(url.pathname)) return
    const cookie = request.headers.cookie
      ?.split('; ')
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1)
    if (cookie && matches(cookie, accessKey)) return

    const now = Date.now()
    failures = failures.filter((time) => now - time < FAILURE_WINDOW)
    const offered = url.searchParams.get('key')?.replace(/[\s-]/g, '').toUpperCase()
    if (offered && failures.length < MAX_FAILURES) {
      if (matches(offered, accessKey)) {
        return reply
          .header('set-cookie', `${COOKIE}=${accessKey}; Path=/; Max-Age=${ONE_YEAR}; HttpOnly; Secure; SameSite=Lax`)
          .redirect('/')
      }
      failures.push(now)
    }
    if (url.pathname.startsWith('/api/')) throw new UserError({ id: 'notConnected' }, 401)
    return reply
      .code(401)
      .type('text/html; charset=utf-8')
      .send(connectPage(offered !== undefined, isHosted))
  })
}

function matches(offered: string, expected: string): boolean {
  const a = Buffer.from(offered)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

const whereToFindKey = (isWrong: boolean, isHosted: boolean) => {
  if (isHosted) return isWrong ? 'Dieser Schlüssel stimmt nicht.' : 'Gib den Schlüssel ein, den du bekommen hast.'
  return isWrong
    ? 'Dieser Schlüssel stimmt nicht. Prüfe ihn im Terminal auf deinem Rechner.'
    : 'Scanne den QR-Code im Terminal auf deinem Rechner oder gib den Schlüssel ein, der darunter steht.'
}

const connectPage = (isWrong: boolean, isHosted: boolean) => `<!doctype html>
<html lang="de">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Deck Tracker verbinden</title>
<style>
  body { margin: 0; padding: 15vh 24px; background: #1d1b2a; color: #e6e3f1; font: 17px/1.5 system-ui, sans-serif }
  main { max-width: 360px; margin: auto }
  input, button { box-sizing: border-box; width: 100%; height: 48px; border-radius: 8px; font: inherit }
  input { border: 1px solid #7d7898; background: #262438; color: inherit; padding: 0 14px; letter-spacing: .1em }
  button { margin-top: 12px; border: 0; background: #b39adf; color: #13111d; font-weight: 700 }
</style>
<main>
  <h1>Gerät verbinden</h1>
  <p>${whereToFindKey(isWrong, isHosted)}</p>
  <form>
    <input name="key" aria-label="Schlüssel" autocomplete="off" autocapitalize="characters" required>
    <button>Verbinden</button>
  </form>
</main>
</html>`
