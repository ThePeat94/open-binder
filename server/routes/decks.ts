import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  type CardCopies,
  cardCopiesSchema,
  type DeckChange,
  type DeckCopy,
  type DeckPatch,
  deckChangesSchema,
  deckCopySchema,
  deckImportSchema,
  deckPatchSchema,
  newDeckSchema,
} from '../../shared/decks.ts'
import { createDeckFromText, importDeckText } from '../deckImport.ts'
import { addCopies, changeDeck, copyDeck, deleteDeck, getDeck, listDecks, updateDeck } from '../decks.ts'
import { MAX_LIST_BYTES } from './collections.ts'

const idParams = z.object({ id: z.coerce.number().int() })
type WithId = { Params: z.infer<typeof idParams> }

export function deckRoutes(app: FastifyInstance, db: DatabaseSync): void {
  app.get('/api/decks', (_request, reply) => {
    reply.send(listDecks(db))
  })
  app.post<{ Body: z.output<typeof newDeckSchema> }>(
    '/api/decks',
    { schema: { body: newDeckSchema } },
    (request, reply) => {
      reply.code(201).send(createDeckFromText(db, request.body))
    },
  )
  app.get<WithId>('/api/decks/:id', { schema: { params: idParams } }, (request, reply) => {
    reply.send(getDeck(db, request.params.id))
  })
  app.patch<WithId & { Body: DeckPatch }>(
    '/api/decks/:id',
    { schema: { params: idParams, body: deckPatchSchema } },
    (request, reply) => {
      reply.send(updateDeck(db, request.params.id, request.body))
    },
  )
  app.delete<WithId>('/api/decks/:id', { schema: { params: idParams } }, (request, reply) => {
    deleteDeck(db, request.params.id)
    reply.code(204).send()
  })
  app.post<WithId & { Body: DeckCopy }>(
    '/api/decks/:id/copy',
    { schema: { params: idParams, body: deckCopySchema } },
    (request, reply) => {
      reply.code(201).send(copyDeck(db, request.params.id, request.body.name))
    },
  )
  app.post<WithId & { Body: { changes: DeckChange[] } }>(
    '/api/decks/:id/cards',
    { schema: { params: idParams, body: deckChangesSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(changeDeck(db, request.params.id, request.body.changes))
    },
  )
  app.post<WithId & { Body: { copies: CardCopies } }>(
    '/api/decks/:id/copies',
    { schema: { params: idParams, body: cardCopiesSchema }, bodyLimit: MAX_LIST_BYTES },
    (request, reply) => {
      reply.send(addCopies(db, request.params.id, request.body.copies))
    },
  )
  app.post<WithId & { Body: z.output<typeof deckImportSchema> }>(
    '/api/decks/:id/import',
    { schema: { params: idParams, body: deckImportSchema } },
    (request, reply) => {
      reply.send(importDeckText(db, request.params.id, request.body))
    },
  )
}
