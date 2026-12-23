import { join } from 'node:path'
import { buildApp } from './app.ts'
import { openDb } from './db.ts'

const root = join(import.meta.dirname, '..')
const port = Number(process.env.PORT ?? 4600)
const host = process.env.HOST ?? '127.0.0.1'

const db = openDb(process.env.DB_PATH ?? join(root, 'data', 'cards.db'))
const app = buildApp({ db, webRoot: join(root, 'dist') })
await app.listen({ port, host })
console.log(`Deck Tracker läuft auf http://localhost:${port}`)
