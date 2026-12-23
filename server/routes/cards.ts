import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { type CardSearch, cardSearchSchema } from '../../shared/api.ts'
import { tagsInputSchema } from '../../shared/collections.ts'
import { getCard, listSets, searchCards } from '../cards.ts'
import { UserError } from '../errors.ts'
import type { Importer } from '../import.ts'
import { listTags, setCardTags } from '../tags.ts'

export function cardRoutes(app: FastifyInstance, db: DatabaseSync, importer: Importer): void {
  app.get<{ Querystring: CardSearch }>(
    '/api/cards',
    { schema: { querystring: cardSearchSchema } },
    (request, reply) => {
      reply.send(searchCards(db, request.query))
    },
  )
  app.get<{ Params: { id: string } }>('/api/cards/:id', (request, reply) => {
    const card = getCard(db, request.params.id)
    if (!card) throw new UserError('Diese Karte gibt es nicht.', 404)
    reply.send(card)
  })
  app.get('/api/sets', (_request, reply) => {
    reply.send(listSets(db))
  })
  app.get('/api/tags', (_request, reply) => {
    reply.send(listTags(db))
  })
  app.put<{ Params: { oracleId: string }; Body: { tags: string[] } }>(
    '/api/tags/:oracleId',
    { schema: { body: tagsInputSchema } },
    (request, reply) => {
      reply.send(setCardTags(db, request.params.oracleId, request.body.tags))
    },
  )
  app.get('/api/import', (_request, reply) => {
    reply.send(importer.status())
  })
  app.post('/api/import', (_request, reply) => {
    void importer.run()
    reply.code(202).send(importer.status())
  })
}
