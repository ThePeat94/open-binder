import { X509Certificate } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { connect, createServer } from 'node:tls'
import { describe, expect, it } from 'vitest'
import { createAuthority, createServerCertificate, isHomeAddress } from './certificates.ts'

/** Resolves with null when a device that trusts the authority accepts the server under this name. */
async function visit(names: string[], name: string): Promise<string | null> {
  const authority = await createAuthority()
  const { key, cert } = await createServerCertificate(authority, names)
  const server = createServer({ key, cert }, (socket) => socket.end())
  server.on('tlsClientError', () => {})
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const problem = await new Promise<string | null>((resolve) => {
    const isAddress = /^[\d.]+$/.test(name)
    const socket = connect({ host: '127.0.0.1', port, ca: authority.cert, ...(!isAddress && { servername: name }) })
    socket.once('secureConnect', () => {
      const leaf = new X509Certificate(socket.getPeerCertificate().raw)
      const fits = isAddress ? leaf.checkIP(name) : leaf.checkHost(name)
      resolve(fits ? null : 'wrong name')
      socket.destroy()
    })
    socket.once('error', (error) => resolve(error.message))
  })
  server.close()
  return problem
}

describe('the authority', () => {
  it('is trusted for addresses and names at home', async () => {
    expect(await visit(['localhost', '127.0.0.1', '192.168.178.20'], '127.0.0.1')).toBeNull()
    expect(await visit(['laptop.local', '127.0.0.1'], 'laptop.local')).toBeNull()
  })

  it('cannot vouch for anything on the internet', async () => {
    expect(await visit(['example.com', '127.0.0.1'], 'example.com')).toBe('permitted subtree violation')
    expect(await visit(['127.0.0.1', '93.184.216.34'], '127.0.0.1')).toBe('permitted subtree violation')
  })

  it('signs certificates that phones accept: short-lived, for servers only, not as another authority', async () => {
    const authority = await createAuthority()
    const leaf = new X509Certificate((await createServerCertificate(authority, ['192.168.1.5'])).cert)
    const root = new X509Certificate(authority.cert)
    expect(leaf.verify(root.publicKey)).toBe(true)
    expect([root.ca, leaf.ca, leaf.keyUsage]).toEqual([true, false, ['1.3.6.1.5.5.7.3.1']])
    const days = (Date.parse(leaf.validTo) - Date.parse(leaf.validFrom)) / 86_400_000
    expect(days).toBeLessThan(398)
  })
})

it('knows home addresses', () => {
  const home = ['192.168.178.20', '10.1.2.3', '172.16.0.1', '172.31.9.9', '100.100.1.1']
  const internet = ['8.8.8.8', '172.32.0.1', '192.169.0.1', '100.128.0.1']
  expect(home.every(isHomeAddress)).toBe(true)
  expect(internet.some(isHomeAddress)).toBe(false)
})
