import type { DatabaseSync } from 'node:sqlite'
import fastifyStatic from '@fastify/static'
import type { FastifyInstance } from 'fastify'
import { OCR_FILES, type ScanInput, scanInputSchema } from '../../shared/scan/api.ts'
import { parseHash } from '../../shared/scan/hash.ts'
import type { ArtworkIndex } from '../scan/artworks.ts'
import { matchScan } from '../scan/match.ts'
import { ocrDirectories } from '../scan/ocrFiles.ts'

export function scanRoutes(app: FastifyInstance, db: DatabaseSync, artworks: ArtworkIndex): void {
  app.get('/api/scan/artworks', (_request, reply) => {
    reply.send(artworks.status())
  })
  app.post('/api/scan/artworks', (_request, reply) => {
    void artworks.run()
    reply.code(202).send(artworks.status())
  })
  app.post<{ Body: ScanInput }>('/api/scan', { schema: { body: scanInputSchema } }, (request, reply) => {
    reply.send(matchScan(db, artworks.hashes(), request.body.hashes.map(parseHash)))
  })
  app.register(fastifyStatic, {
    root: Object.values(ocrDirectories),
    prefix: OCR_FILES,
    decorateReply: false,
    index: false,
    maxAge: '7d',
  })
}
