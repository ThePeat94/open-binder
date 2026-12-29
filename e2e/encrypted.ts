import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { request as forward } from 'node:http'
import { createServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'

const CERTIFICATE = '-x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost'

/** Answers under HTTPS for a program that only speaks HTTP, as the web server on the internet does. */
export async function startEncrypted(address: string, directory: string): Promise<{ port: number; stop: () => void }> {
  const keyFile = join(directory, 'made-up-tls.txt')
  const cert = execFileSync('openssl', ['req', ...CERTIFICATE.split(' '), '-keyout', keyFile], { stdio: 'pipe' })
  const server = createServer({ key: readFileSync(keyFile), cert }, (request, response) => {
    const { method, headers } = request
    const forwarded = forward(address + request.url, { method, headers }, (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(response)
    })
    forwarded.on('error', () => response.destroy())
    request.pipe(forwarded)
  })
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const stop = () => {
    server.close()
    server.closeAllConnections()
  }
  return { port: (server.address() as AddressInfo).port, stop }
}
