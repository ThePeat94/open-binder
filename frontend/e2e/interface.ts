import type { AddressInfo } from 'node:net'
import { preview } from 'vite'
import type { Certificate } from './certificate.ts'
import { startNginx } from './nginx.ts'

/** Delivers the built interface and passes requests for data on to the program, as at home. */
async function startVite(program: string, _folder: string, https?: Certificate) {
  const server = await preview({
    logLevel: 'error',
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': program }, ...(https && { https }) },
  })
  const { port } = server.httpServer.address() as AddressInfo
  return { address: `${https ? 'https' : 'http'}://127.0.0.1:${port}`, stop: () => server.close() }
}

/** With `NGINX_PATH`, all tests run with the web server that is used on the internet. */
export const startInterface = process.env.NGINX_PATH ? startNginx : startVite
