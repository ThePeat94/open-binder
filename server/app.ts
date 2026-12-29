import { X509Certificate } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyInstance } from 'fastify'
import type { ZodType } from 'zod'
import type { Message } from '../shared/messages.ts'
import { requireAccessKey } from './access.ts'
import { type Backfill, createBackfill } from './backfill.ts'
import { UserError } from './errors.ts'
import { createImporter, type Importer } from './import.ts'
import { createLocalNames, type LocalNames } from './localNames.ts'
import { cardRoutes } from './routes/cards.ts'
import { collectionRoutes } from './routes/collections.ts'
import { deckRoutes } from './routes/decks.ts'
import { priceRoutes } from './routes/prices.ts'
import { scanRoutes } from './routes/scan.ts'
import { tagRoutes } from './routes/tags.ts'
import { type ArtworkIndex, createArtworkIndex } from './scan/artworks.ts'

export type AppOptions = {
  db: DatabaseSync
  importer?: Importer
  backfill?: Backfill
  artworks?: ArtworkIndex
  localNames?: LocalNames
  webRoot?: string
  https?: { key: string; cert: string; authority: string }
  accessKey?: string
  /** Runs on a server on the internet instead of the user's own computer. */
  isHosted?: boolean
}

export function buildApp(options: AppOptions): FastifyInstance {
  const { db, webRoot, https, accessKey, isHosted = false } = options
  const { importer = createImporter(db), backfill = createBackfill(db), artworks = createArtworkIndex(db) } = options
  const { localNames = createLocalNames(db) } = options
  // Browsers keep connections open for later, and closing would wait for them.
  const forceCloseConnections = true
  const app: FastifyInstance = https
    ? (Fastify({ https, forceCloseConnections }) as unknown as FastifyInstance)
    : Fastify({ forceCloseConnections })
  if (accessKey) requireAccessKey(app, accessKey, isHosted)

  app.setValidatorCompiler<ZodType>(({ schema }) => (data) => {
    const result = schema.safeParse(data)
    return result.success ? { value: result.data } : { error: result.error }
  })
  app.setErrorHandler<Error & { statusCode?: number; validation?: unknown }>((error, _request, reply) => {
    const send = (statusCode: number, message: Message) => reply.code(statusCode).send({ error: message })
    if (error instanceof UserError) return send(error.statusCode, error.detail)
    if (error.validation) return send(400, { id: 'invalidInput' })
    const statusCode = error.statusCode ?? 500
    if (statusCode >= 500) console.error(error)
    return send(statusCode, { id: 'unexpected', isHosted })
  })
  app.addHook('onRequest', async (request) => {
    const site = request.headers['sec-fetch-site']
    if (request.method !== 'GET' && (site === 'cross-site' || site === 'same-site')) {
      throw new UserError({ id: 'foreignSite' }, 403)
    }
  })

  cardRoutes(app, db, importer, localNames)
  collectionRoutes(app, db)
  tagRoutes(app, db)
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
    app.register(fastifyStatic, {
      root: webRoot,
      setHeaders(reply, path) {
        // The names of these files change with their content.
        if (path.startsWith(join(webRoot, 'assets')))
          reply.header('cache-control', 'public, max-age=31536000, immutable')
      },
    })
    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && !request.url.startsWith('/api/')) return reply.sendFile('index.html')
      throw new UserError({ id: 'notFound' }, 404)
    })
  }
  return app
}
