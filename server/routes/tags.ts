import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import {
  type TagChange,
  tagChangesSchema,
  tagInputSchema,
  tagsInputSchema,
  tagsOfCardsSchema,
} from '../../shared/collections.ts'
import { changeTags, deleteTag, listSharedTags, listTags, renameTag, setCardTags } from '../tags.ts'
import { MAX_LIST_BYTES } from './collections.ts'

export function tagRoutes(app: FastifyInstance, db: DatabaseSync): void {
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
  app.patch<{ Params: { name: string }; Body: { name: string } }>(
    '/api/tags/:name',
    { schema: { body: tagInputSchema } },
    (request, reply) => {
      renameTag(db, request.params.name, request.body.name)
      reply.code(204).send()
    },
  )
  app.delete<{ Params: { name: string } }>('/api/tags/:name', (request, reply) => {
    deleteTag(db, request.params.name)
    reply.code(204).send()
  })
  app.post<{ Body: { cardIds: string[] } }>(
    '/api/tags/shared',
    { schema: { body: tagsOfCardsSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(listSharedTags(db, request.body.cardIds))
    },
  )
  app.post<{ Body: { changes: TagChange[] } }>(
    '/api/tags/change',
    { schema: { body: tagChangesSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(changeTags(db, request.body.changes))
    },
  )
}
