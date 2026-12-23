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
  type Move,
  moveAllInputSchema,
  movesInputSchema,
  newEntrySchema,
  printingSwitchSchema,
} from '../../shared/collections.ts'
import {
  addEntry,
  createCollection,
  deleteCollection,
  deleteEntry,
  listCollections,
  moveAll,
  moveCopies,
  removeCopies,
  renameCollection,
  searchEntries,
  switchPrinting,
  updateEntry,
} from '../collections.ts'
import { exportCsv, importCsv } from '../csv.ts'

const MAX_CSV_BYTES = 20 * 1024 * 1024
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

  app.post<WithId & { Body: z.infer<typeof moveAllInputSchema> }>(
    '/api/collections/:id/move',
    { schema: { params: idParams, body: moveAllInputSchema } },
    (request, reply) => {
      reply.send(moveAll(db, request.params.id, request.body.to))
    },
  )

  app.addContentTypeParser('text/csv', { parseAs: 'string', bodyLimit: MAX_CSV_BYTES }, (_request, body, done) =>
    done(null, body),
  )
  app.post<WithId & { Body: string }>(
    '/api/collections/:id/import',
    { schema: { params: idParams }, bodyLimit: MAX_CSV_BYTES },
    (request, reply) => {
      reply.send(importCsv(db, request.params.id, request.body))
    },
  )
  app.get<{ Querystring: { collection?: number } }>(
    '/api/export',
    { schema: { querystring: z.object({ collection: z.coerce.number().int().optional() }) } },
    (request, reply) => {
      reply
        .type('text/csv; charset=utf-8')
        .header('Content-Disposition', 'attachment; filename="sammlung.csv"')
        .send(exportCsv(db, request.query.collection))
    },
  )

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
  app.delete<{ Body: z.output<typeof newEntrySchema> }>(
    '/api/entries',
    { schema: { body: newEntrySchema } },
    (request, reply) => {
      removeCopies(db, request.body)
      reply.code(204).send()
    },
  )
  app.post<{ Body: z.output<typeof printingSwitchSchema> }>(
    '/api/entries/switch',
    { schema: { body: printingSwitchSchema } },
    (request, reply) => {
      reply.send(switchPrinting(db, request.body))
    },
  )
  app.post<{ Body: { moves: Move[] } }>(
    '/api/entries/move',
    { schema: { body: movesInputSchema } },
    (request, reply) => {
      reply.send(moveCopies(db, request.body.moves))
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
