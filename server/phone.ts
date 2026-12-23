import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { generate } from 'selfsigned'
import { createAccessKey } from './access.ts'

const VALID_DAYS = 365
const RENEW_BEFORE_DAYS = 30
const DAY = 24 * 60 * 60 * 1000

type Certificate = { addresses: string[]; expires: number; key: string; cert: string }

export type PhoneSetup = { accessKey: string; addresses: string[]; https: { key: string; cert: string } }

export async function loadPhoneSetup(dir: string, addresses = localAddresses()): Promise<PhoneSetup> {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const keyFile = join(dir, 'access-key.txt')
  if (!existsSync(keyFile)) writePrivate(keyFile, createAccessKey())
  const certificate = await loadCertificate(join(dir, 'certificate.json'), addresses)
  return {
    accessKey: readFileSync(keyFile, 'utf8').trim(),
    addresses,
    https: { key: certificate.key, cert: certificate.cert },
  }
}

async function loadCertificate(file: string, addresses: string[]): Promise<Certificate> {
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Certificate
    const covers = addresses.every((address) => saved.addresses.includes(address))
    if (covers && saved.expires - Date.now() > RENEW_BEFORE_DAYS * DAY) return saved
  }
  const expires = Date.now() + VALID_DAYS * DAY
  const { private: key, cert } = await generate([{ name: 'commonName', value: 'Deck Tracker' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate: new Date(expires),
    extensions: [
      { name: 'extKeyUsage', serverAuth: true },
      {
        name: 'subjectAltName',
        altNames: [{ type: 2, value: 'localhost' }, ...addresses.map((ip) => ({ type: 7 as const, ip }))],
      },
    ],
  })
  const certificate = { addresses, expires, key, cert }
  writePrivate(file, JSON.stringify(certificate))
  return certificate
}

function writePrivate(file: string, content: string): void {
  writeFileSync(file, content, { mode: 0o600 })
  chmodSync(file, 0o600)
}

/** Wi-Fi and Ethernet first, VPN and virtual adapters last. */
export function localAddresses(interfaces = networkInterfaces()): string[] {
  return Object.entries(interfaces)
    .flatMap(([name, entries = []]) =>
      entries
        .filter((entry) => entry.family === 'IPv4' && !entry.internal)
        .map((entry) => ({ address: entry.address, rank: /^(en|eth|wl)/.test(name) ? 0 : 1 })),
    )
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.address)
}
