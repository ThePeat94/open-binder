import { existsSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyInstance } from 'fastify'
import type { ZodType } from 'zod'
import { type CardSearch, cardSearchSchema } from '../shared/api.ts'
import { requireAccessKey } from './access.ts'
import { getCard, listSets, searchCards } from './cards.ts'
import { createImporter, type Importer } from './import.ts'

export type AppOptions = {
  db: DatabaseSync
  importer?: Importer
  webRoot?: string
  https?: { key: string; cert: string }
  accessKey?: string
}

export function buildApp(options: AppOptions): FastifyInstance {
  const { db, importer = createImporter(db), webRoot, https, accessKey } = options
  const app: FastifyInstance = https ? (Fastify({ https }) as unknown as FastifyInstance) : Fastify()
  if (accessKey) requireAccessKey(app, accessKey)

  app.setValidatorCompiler<ZodType>(({ schema }) => (data) => {
    const result = schema.safeParse(data)
    return result.success ? { value: result.data } : { error: result.error }
  })

  app.addHook('onRequest', async (request, reply) => {
    const site = request.headers['sec-fetch-site']
    if (request.method !== 'GET' && (site === 'cross-site' || site === 'same-site')) {
      return reply.code(403).send({ message: 'Anfragen von fremden Seiten sind nicht erlaubt.' })
    }
  })

  app.get<{ Querystring: CardSearch }>(
    '/api/cards',
    { schema: { querystring: cardSearchSchema } },
    (request, reply) => {
      reply.send(searchCards(db, request.query))
    },
  )
  app.get<{ Params: { id: string } }>('/api/cards/:id', (request, reply) => {
    const card = getCard(db, request.params.id)
    if (card) reply.send(card)
    else reply.code(404).send({ message: 'Diese Karte gibt es nicht.' })
  })
  app.get('/api/sets', (_request, reply) => {
    reply.send(listSets(db))
  })
  app.get('/api/import', (_request, reply) => {
    reply.send(importer.status())
  })
  app.post('/api/import', (_request, reply) => {
    void importer.run()
    reply.code(202).send(importer.status())
  })

  if (webRoot && existsSync(webRoot)) {
    app.register(fastifyStatic, { root: webRoot })
    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && !request.url.startsWith('/api/')) return reply.sendFile('index.html')
      return reply.code(404).send({ message: 'Nicht gefunden.' })
    })
  }
  return app
}
