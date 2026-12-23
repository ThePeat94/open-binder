import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { hostname, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { createAccessKey } from './access.ts'
import { type Certificate, createAuthority, createServerCertificate, isHomeAddress } from './certificates.ts'

const RENEW_BEFORE_DAYS = 30
const DAY = 24 * 60 * 60 * 1000

export type PhoneSetup = {
  accessKey: string
  addresses: string[]
  /** With `authority` a phone can trust this server, which it has to before it installs the app. */
  https: { key: string; cert: string; authority: string }
}

export async function loadPhoneSetup(dir: string, addresses = localAddresses()): Promise<PhoneSetup> {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const keyFile = join(dir, 'access-key.txt')
  if (!existsSync(keyFile)) writePrivate(keyFile, createAccessKey())
  const authority = await loadAuthority(join(dir, 'authority.json'))
  const names = ['localhost', ...localNames(), ...addresses.filter(isHomeAddress)]
  const { key, cert } = await loadCertificate(join(dir, 'certificate.json'), authority, names)
  return {
    accessKey: readFileSync(keyFile, 'utf8').trim(),
    addresses,
    https: { key, cert, authority: authority.cert },
  }
}

/** Kept as long as possible, because every phone has to trust a new one by hand. */
async function loadAuthority(file: string): Promise<Certificate> {
  const saved = readJson<Certificate>(file)
  if (saved && isFresh(saved)) return saved
  const authority = await createAuthority()
  writePrivate(file, JSON.stringify(authority))
  return authority
}

async function loadCertificate(file: string, authority: Certificate, names: string[]): Promise<Certificate> {
  const saved = readJson<Certificate & { names?: string[] }>(file)
  const covers = names.every((name) => saved?.names?.includes(name))
  if (saved && covers && isFresh(saved) && saved.cert.endsWith(authority.cert)) return saved
  const certificate = await createServerCertificate(authority, names)
  writePrivate(file, JSON.stringify({ ...certificate, names }))
  return certificate
}

const isFresh = ({ expires }: Certificate) => expires - Date.now() > RENEW_BEFORE_DAYS * DAY

function readJson<T>(file: string): T | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null
}

/** Macs announce such a name in the network. It stays when the address changes. */
export const localNames = (name = hostname()) => (/^[a-z\d-]+\.local$/i.test(name) ? [name.toLowerCase()] : [])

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
