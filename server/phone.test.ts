import { X509Certificate } from 'node:crypto'
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from './app.ts'
import { openDb } from './db.ts'
import { loadPhoneSetup, localAddresses, localNames } from './phone.ts'

const KEY = 'ABCDEFGH2345'
const app = () => buildApp({ db: openDb(':memory:'), accessKey: KEY })

describe('access key', () => {
  it('blocks devices without the key', async () => {
    expect((await app().inject('/api/cards')).statusCode).toBe(401)
    const page = await app().inject('/karten')
    expect(page.statusCode).toBe(401)
    expect(page.body).toContain('Gerät verbinden')
  })

  it('connects a device once and recognizes it afterwards', async () => {
    const server = app()
    const connect = await server.inject(`/?key=${KEY}`)
    expect(connect.headers.location).toBe('/')
    const cookie = String(connect.headers['set-cookie']).split(';')[0]
    expect((await server.inject({ url: '/api/cards', headers: { cookie } })).statusCode).toBe(200)
  })

  it('does not send people to a terminal they do not have when it runs on a server', async () => {
    const hosted = buildApp({ db: openDb(':memory:'), accessKey: KEY, isHosted: true })
    const pages = [await hosted.inject('/'), await hosted.inject('/?key=WRONG')]
    expect(pages.map(({ body }) => body.match(/<p>(.*)<\/p>/)?.[1])).toEqual([
      'Gib den Schlüssel ein, den du bekommen hast.',
      'Dieser Schlüssel stimmt nicht.',
    ])
  })

  it('accepts the key as typed by hand', async () => {
    expect((await app().inject('/?key=abcd-efgh%202345')).statusCode).toBe(302)
  })

  it('stops accepting keys after too many wrong ones', async () => {
    const server = app()
    for (let attempt = 0; attempt < 20; attempt++) await server.inject('/?key=WRONG')
    expect((await server.inject(`/?key=${KEY}`)).statusCode).toBe(401)
  })
})

describe('loadPhoneSetup', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'phone-'))
  })
  afterEach(() => rmSync(dir, { recursive: true }))

  it('keeps everything until the address changes, and the authority even then', async () => {
    const first = await loadPhoneSetup(dir, ['192.168.1.5'])
    expect(await loadPhoneSetup(dir, ['192.168.1.5'])).toEqual(first)
    const moved = await loadPhoneSetup(dir, ['10.0.0.7'])
    expect(moved.accessKey).toBe(first.accessKey)
    expect(moved.https.authority).toBe(first.https.authority)
    expect(new X509Certificate(moved.https.cert).checkIP('10.0.0.7')).toBe('10.0.0.7')
    for (const file of ['access-key.txt', 'authority.json', 'certificate.json']) {
      expect(statSync(join(dir, file)).mode & 0o777).toBe(0o600)
    }
  })

  it('replaces the self-signed certificate of earlier versions', async () => {
    const old = { addresses: ['192.168.1.5'], expires: Date.now() + 1e10, key: 'old', cert: 'old' }
    writeFileSync(join(dir, 'certificate.json'), JSON.stringify(old))
    const { https } = await loadPhoneSetup(dir, ['192.168.1.5'])
    expect(new X509Certificate(https.cert).verify(new X509Certificate(https.authority).publicKey)).toBe(true)
  })

  it('hands out the authority without a key, but only its public part', async () => {
    const { https, accessKey } = await loadPhoneSetup(dir, ['192.168.1.5'])
    const file = await buildApp({ db: openDb(':memory:'), https, accessKey }).inject('/deck-tracker.crt')
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toBe('application/x-x509-ca-cert')
    expect(new X509Certificate(file.rawPayload).toString()).toBe(new X509Certificate(https.authority).toString())
  })
})

it('only counts names that the network announces', () => {
  expect(localNames('Laptop.local')).toEqual(['laptop.local'])
  expect(localNames('laptop.example.com')).toEqual([])
})

it('prefers Wi-Fi over VPN addresses', () => {
  const entry = { netmask: '', mac: '', cidr: null, family: 'IPv4' as const, internal: false }
  expect(
    localAddresses({
      utun3: [{ ...entry, address: '10.8.0.2' }],
      lo0: [{ ...entry, address: '127.0.0.1', internal: true }],
      en0: [{ ...entry, address: '192.168.1.5' }],
    }),
  ).toEqual(['192.168.1.5', '10.8.0.2'])
})
