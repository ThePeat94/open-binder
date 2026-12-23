import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  type DeckChange,
  type DeckPatch,
  deckChangesSchema,
  deckImportSchema,
  deckPatchSchema,
  newDeckSchema,
} from '../../shared/decks.ts'
import { formatDeckText } from '../../shared/deckText.ts'
import { createDeckFromText, importDeckText } from '../deckImport.ts'
import { changeDeck, copyDeck, deleteDeck, getDeck, listDecks, updateDeck } from '../decks.ts'

const idParams = z.object({ id: z.coerce.number().int() })
type WithId = { Params: z.infer<typeof idParams> }
const exportSchema = z.object({ printings: z.stringbool().default(true) })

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
  app.post<WithId>('/api/decks/:id/copy', { schema: { params: idParams } }, (request, reply) => {
    reply.code(201).send(copyDeck(db, request.params.id))
  })
  app.post<WithId & { Body: { changes: DeckChange[] } }>(
    '/api/decks/:id/cards',
    { schema: { params: idParams, body: deckChangesSchema } },
    (request, reply) => {
      reply.send(changeDeck(db, request.params.id, request.body.changes))
    },
  )
  app.post<WithId & { Body: z.output<typeof deckImportSchema> }>(
    '/api/decks/:id/import',
    { schema: { params: idParams, body: deckImportSchema } },
    (request, reply) => {
      reply.send(importDeckText(db, request.params.id, request.body))
    },
  )
  app.get<WithId & { Querystring: z.output<typeof exportSchema> }>(
    '/api/decks/:id/text',
    { schema: { params: idParams, querystring: exportSchema } },
    (request, reply) => {
      reply.type('text/plain; charset=utf-8').send(formatDeckText(getDeck(db, request.params.id).list, request.query))
    },
  )
}
