import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  type CollectionInput,
  collectionInputSchema,
  type EntryPatch,
  type EntrySearch,
  entryPatchSchema,
  entrySearchSchema,
  newEntrySchema,
} from '../../shared/collections.ts'
import {
  addEntry,
  createCollection,
  deleteCollection,
  deleteEntry,
  listCollections,
  renameCollection,
  searchEntries,
  updateEntry,
} from '../collections.ts'

const idParams = z.object({ id: z.coerce.number().int() })
type WithId = { Params: z.infer<typeof idParams> }

export function collectionRoutes(app: FastifyInstance, db: DatabaseSync): void {
  app.get('/api/collections', (_request, reply) => {
    reply.send(listCollections(db))
  })
  app.post<{ Body: CollectionInput }>(
    '/api/collections',
    { schema: { body: collectionInputSchema } },
    (request, reply) => {
      reply.code(201).send(createCollection(db, request.body.name))
    },
  )
  app.patch<WithId & { Body: CollectionInput }>(
    '/api/collections/:id',
    { schema: { params: idParams, body: collectionInputSchema } },
    (request, reply) => {
      renameCollection(db, request.params.id, request.body.name)
      reply.code(204).send()
    },
  )
  app.delete<WithId>('/api/collections/:id', { schema: { params: idParams } }, (request, reply) => {
    deleteCollection(db, request.params.id)
    reply.code(204).send()
  })

  app.get<{ Querystring: EntrySearch }>(
    '/api/entries',
    { schema: { querystring: entrySearchSchema } },
    (request, reply) => {
      reply.send(searchEntries(db, request.query))
    },
  )
  app.post<{ Body: z.output<typeof newEntrySchema> }>(
    '/api/entries',
    { schema: { body: newEntrySchema } },
    (request, reply) => {
      reply.code(201).send(addEntry(db, request.body))
    },
  )
  app.patch<WithId & { Body: EntryPatch }>(
    '/api/entries/:id',
    { schema: { params: idParams, body: entryPatchSchema } },
    (request, reply) => {
      reply.send(updateEntry(db, request.params.id, request.body))
    },
  )
  app.delete<WithId>('/api/entries/:id', { schema: { params: idParams } }, (request, reply) => {
    deleteEntry(db, request.params.id)
    reply.code(204).send()
  })
}
