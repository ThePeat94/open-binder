import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { type CardSearch, cardSearchSchema } from '../../shared/api.ts'
import { LANGUAGES, type Language } from '../../shared/collections.ts'
import { getCard, listSets, searchCards } from '../cards.ts'
import { UserError } from '../errors.ts'
import type { Importer } from '../import.ts'
import type { LocalNames } from '../localNames.ts'

const localNameSchema = z.object({ id: z.string(), language: z.enum(LANGUAGES) })

export function cardRoutes(app: FastifyInstance, db: DatabaseSync, importer: Importer, localNames: LocalNames): void {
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
  app.get<{ Params: { id: string; language: Language } }>(
    '/api/cards/:id/names/:language',
    { schema: { params: localNameSchema } },
    async ({ params }) => ({ name: await localNames.find(params.id, params.language) }),
  )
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
