import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  type CollectionInput,
  type CollectionPatch,
  type Copy,
  type CopySearch,
  collectionInputSchema,
  collectionPatchSchema,
  copiesInputSchema,
  copySchema,
  copySearchSchema,
  type DeletedCollection,
  deletedCollectionSchema,
  type EntryPatch,
  type EntrySearch,
  entryPatchSchema,
  entrySearchSchema,
  type Move,
  moveAllInputSchema,
  movesInputSchema,
  newEntrySchema,
  printingSwitchSchema,
  type RemovedCopy,
  removedCopiesSchema,
} from '../../shared/collections.ts'
import { type ListInput, type ListResult, listInputSchema, listResultSchema } from '../../shared/listImport.ts'
import {
  addEntry,
  createCollection,
  deleteCollection,
  deleteEntry,
  listCollections,
  listCopies,
  moveAll,
  moveCopies,
  removeCopies,
  restoreCollection,
  restoreCopies,
  searchEntries,
  switchPrinting,
  updateCollection,
  updateEntry,
} from '../collections.ts'
import { exportCsv } from '../csv.ts'
import { importList, previewList, undoListImport } from '../listImport.ts'

export const MAX_LIST_BYTES = 20 * 1024 * 1024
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
      reply.code(201).send(createCollection(db, request.body.name, request.body.color))
    },
  )
  app.patch<WithId & { Body: CollectionPatch }>(
    '/api/collections/:id',
    { schema: { params: idParams, body: collectionPatchSchema } },
    (request, reply) => {
      updateCollection(db, request.params.id, request.body)
      reply.code(204).send()
    },
  )
  app.delete<WithId & { Querystring: { keepCards: boolean } }>(
    '/api/collections/:id',
    { schema: { params: idParams, querystring: z.object({ keepCards: z.stringbool() }) } },
    (request, reply) => {
      reply.send(deleteCollection(db, request.params.id, request.query.keepCards))
    },
  )
  app.post<{ Body: DeletedCollection }>(
    '/api/collections/restore',
    { schema: { body: deletedCollectionSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      restoreCollection(db, request.body)
      reply.code(204).send()
    },
  )

  app.post<WithId & { Body: z.infer<typeof moveAllInputSchema> }>(
    '/api/collections/:id/move',
    { schema: { params: idParams, body: moveAllInputSchema } },
    (request, reply) => {
      reply.send(moveAll(db, request.params.id, request.body.to))
    },
  )

  app.post<{ Body: ListInput }>(
    '/api/entries/import/preview',
    { schema: { body: listInputSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(previewList(db, request.body))
    },
  )
  app.post<{ Body: ListInput }>(
    '/api/entries/import',
    { schema: { body: listInputSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(importList(db, request.body))
    },
  )
  app.post<{ Body: ListResult }>(
    '/api/entries/import/undo',
    { schema: { body: listResultSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      undoListImport(db, request.body)
      reply.code(204).send()
    },
  )
  app.get<{ Querystring: { collection?: number } }>(
    '/api/export',
    { schema: { querystring: z.object({ collection: z.coerce.number().int().optional() }) } },
    (request, reply) => {
      reply
        .type('text/csv; charset=utf-8')
        .header('Content-Disposition', 'attachment; filename="collection.csv"')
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
  app.get<{ Querystring: CopySearch }>(
    '/api/entries/copies',
    { schema: { querystring: copySearchSchema } },
    (request, reply) => {
      reply.send(listCopies(db, request.query))
    },
  )
  app.post<{ Body: z.output<typeof newEntrySchema> }>(
    '/api/entries',
    { schema: { body: newEntrySchema } },
    (request, reply) => {
      reply.code(201).send(addEntry(db, request.body))
    },
  )
  app.delete<{ Body: Copy }>('/api/entries', { schema: { body: copySchema } }, (request, reply) => {
    removeCopies(db, [request.body])
    reply.code(204).send()
  })
  app.post<{ Body: { copies: Copy[] } }>(
    '/api/entries/remove',
    { schema: { body: copiesInputSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(removeCopies(db, request.body.copies))
    },
  )
  app.post<{ Body: { copies: RemovedCopy[] } }>(
    '/api/entries/restore',
    { schema: { body: removedCopiesSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      restoreCopies(db, request.body.copies)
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
    { schema: { body: movesInputSchema }, bodyLimit: MAX_LIST_BYTES },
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
