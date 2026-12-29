import type { AddressInfo } from 'node:net'
import { preview } from 'vite'

type Certificate = { key: string; cert: string }

/** Delivers the built interface and passes requests for data on to the program, as at home. */
export async function startInterface(program: string, https?: Certificate) {
  const server = await preview({
    logLevel: 'error',
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': program }, ...(https && { https }) },
  })
  const { port } = server.httpServer.address() as AddressInfo
  return { address: `${https ? 'https' : 'http'}://127.0.0.1:${port}`, stop: () => server.close() }
}
