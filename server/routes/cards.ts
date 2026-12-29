import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { type CardSearch, cardSearchSchema } from '../../shared/api.ts'
import { getCard, listSets, searchCards } from '../cards.ts'
import { UserError } from '../errors.ts'
import type { Importer } from '../import.ts'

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
    if (!card) throw new UserError({ id: 'unknownCard' }, 404)
    reply.send(card)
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
}
