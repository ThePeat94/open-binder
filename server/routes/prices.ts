import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { type MoversSearch, moversSearchSchema, type ValueSearch, valueSearchSchema } from '../../shared/prices.ts'
import { getPriceHistory, getPriceMovers, getValueHistory } from '../prices.ts'

export function priceRoutes(app: FastifyInstance, db: DatabaseSync): void {
  app.get<{ Params: { id: string } }>('/api/prices/cards/:id', (request, reply) => {
    reply.send(getPriceHistory(db, request.params.id))
  })
  app.get<{ Querystring: ValueSearch }>(
    '/api/prices/value',
    { schema: { querystring: valueSearchSchema } },
    (request, reply) => {
      reply.send(getValueHistory(db, request.query.collection))
    },
  )
  app.get<{ Querystring: MoversSearch }>(
    '/api/prices/movers',
    { schema: { querystring: moversSearchSchema } },
    (request, reply) => {
      reply.send(getPriceMovers(db, request.query))
    },
  )
}
