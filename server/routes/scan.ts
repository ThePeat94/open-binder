import type { FastifyInstance } from 'fastify'
import type { ArtworkIndex } from '../scan/artworks.ts'

export function scanRoutes(app: FastifyInstance, artworks: ArtworkIndex): void {
  app.get('/api/scan/artworks', (_request, reply) => {
    reply.send(artworks.status())
  })
  app.post('/api/scan/artworks', (_request, reply) => {
    void artworks.run()
    reply.code(202).send(artworks.status())
  })
}
