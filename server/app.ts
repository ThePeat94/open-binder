import { X509Certificate } from 'node:crypto'
import { existsSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyInstance } from 'fastify'
import type { ZodType } from 'zod'
import { requireAccessKey } from './access.ts'
import { type Backfill, createBackfill } from './backfill.ts'
import { UserError } from './errors.ts'
import { createImporter, type Importer } from './import.ts'
import { cardRoutes } from './routes/cards.ts'
import { collectionRoutes } from './routes/collections.ts'
import { deckRoutes } from './routes/decks.ts'
import { priceRoutes } from './routes/prices.ts'
import { scanRoutes } from './routes/scan.ts'
import { type ArtworkIndex, createArtworkIndex } from './scan/artworks.ts'

export type AppOptions = {
  db: DatabaseSync
  importer?: Importer
  backfill?: Backfill
  artworks?: ArtworkIndex
  webRoot?: string
  https?: { key: string; cert: string; authority: string }
  accessKey?: string
  /** Runs on a server on the internet instead of the user's own computer. */
  isHosted?: boolean
}

export function buildApp(options: AppOptions): FastifyInstance {
  const { db, webRoot, https, accessKey, isHosted } = options
  const { importer = createImporter(db), backfill = createBackfill(db), artworks = createArtworkIndex(db) } = options
  const app: FastifyInstance = https ? (Fastify({ https }) as unknown as FastifyInstance) : Fastify()
  if (accessKey) requireAccessKey(app, accessKey, isHosted)

  app.setValidatorCompiler<ZodType>(({ schema }) => (data) => {
    const result = schema.safeParse(data)
    return result.success ? { value: result.data } : { error: result.error }
  })
  app.setErrorHandler<Error & { statusCode?: number; validation?: unknown }>((error, _request, reply) => {
    if (error instanceof UserError) return reply.code(error.statusCode).send({ message: error.message })
    if (error.validation) return reply.code(400).send({ message: 'Die Eingabe ist ungültig.' })
    const statusCode = error.statusCode ?? 500
    if (statusCode >= 500) console.error(error)
    const details = isHosted ? 'im Protokoll des Servers' : 'im Terminal'
    return reply.code(statusCode).send({ message: `Das hat nicht geklappt. Details stehen ${details}.` })
  })
  app.addHook('onRequest', async (request, reply) => {
    const site = request.headers['sec-fetch-site']
    if (request.method !== 'GET' && (site === 'cross-site' || site === 'same-site')) {
      return reply.code(403).send({ message: 'Anfragen von fremden Seiten sind nicht erlaubt.' })
    }
  })

  cardRoutes(app, db, importer)
  collectionRoutes(app, db)
  priceRoutes(app, db, backfill)
  deckRoutes(app, db)
  scanRoutes(app, db, artworks)
  if (https) {
    const authority = new X509Certificate(https.authority).raw
    app.get('/deck-tracker.crt', (_request, reply) => {
      reply
        .type('application/x-x509-ca-cert')
        .header('content-disposition', 'attachment; filename="deck-tracker.crt"')
        .send(authority)
    })
  }

  if (webRoot && existsSync(webRoot)) {
    app.register(fastifyStatic, { root: webRoot })
    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && !request.url.startsWith('/api/')) return reply.sendFile('index.html')
      return reply.code(404).send({ message: 'Nicht gefunden.' })
    })
  }
  return app
}
