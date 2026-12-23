import { KeyObject, randomBytes, webcrypto } from 'node:crypto'
import {
  AuthorityKeyIdentifierExtension,
  BasicConstraintsExtension,
  ExtendedKeyUsage,
  ExtendedKeyUsageExtension,
  Extension,
  type GeneralNameType,
  KeyUsageFlags,
  KeyUsagesExtension,
  SubjectAlternativeNameExtension,
  SubjectKeyIdentifierExtension,
  X509Certificate,
  X509CertificateGenerator,
} from '@peculiar/x509'

const DAY = 24 * 60 * 60 * 1000
const AUTHORITY_DAYS = 3650
/** Phones refuse certificates that are valid for much longer. */
const SERVER_DAYS = 365
const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }
const HOME_DOMAINS = ['local', 'localhost']
const HOME_NETWORKS: [address: number[], mask: number[]][] = [
  [bytes('10.0.0.0'), bytes('255.0.0.0')],
  [bytes('100.64.0.0'), bytes('255.192.0.0')],
  [bytes('127.0.0.0'), bytes('255.0.0.0')],
  [bytes('172.16.0.0'), bytes('255.240.0.0')],
  [bytes('192.168.0.0'), bytes('255.255.0.0')],
]

export type Certificate = { key: string; cert: string; expires: number }

/** A phone that trusts this authority trusts every address of this server, but only inside a home network. */
export async function createAuthority(): Promise<Certificate> {
  const keys = await createKeys()
  const name = `CN=Deck Tracker ${randomBytes(2).toString('hex').toUpperCase()}`
  return issue(name, name, keys, keys, AUTHORITY_DAYS, [
    new BasicConstraintsExtension(true, 0, true),
    new KeyUsagesExtension(KeyUsageFlags.keyCertSign | KeyUsageFlags.cRLSign, true),
    await SubjectKeyIdentifierExtension.create(keys.publicKey, false, webcrypto as Crypto),
    homeNetworksOnly(),
  ])
}

export async function createServerCertificate(authority: Certificate, names: string[]): Promise<Certificate> {
  const issuer = new X509Certificate(authority.cert)
  const issuerKeys = await readKeys(authority, issuer)
  const keys = await createKeys()
  const { key, cert, expires } = await issue('CN=Deck Tracker', issuer.subject, keys, issuerKeys, SERVER_DAYS, [
    new BasicConstraintsExtension(false, undefined, true),
    new KeyUsagesExtension(KeyUsageFlags.digitalSignature, true),
    new ExtendedKeyUsageExtension([ExtendedKeyUsage.serverAuth]),
    new SubjectAlternativeNameExtension(
      names.map((value) => ({ type: (isAddress(value) ? 'ip' : 'dns') as GeneralNameType, value })),
    ),
    await SubjectKeyIdentifierExtension.create(keys.publicKey, false, webcrypto as Crypto),
    await AuthorityKeyIdentifierExtension.create(issuerKeys.publicKey, false, webcrypto as Crypto),
  ])
  return { key, cert: `${cert}\n${authority.cert}`, expires }
}

/** Other addresses would break the promise the authority makes about home networks. */
export function isHomeAddress(address: string): boolean {
  return HOME_NETWORKS.some(([network, mask]) =>
    bytes(address).every((byte, index) => (byte & (mask[index] as number)) === network[index]),
  )
}

async function issue(
  subject: string,
  issuer: string,
  keys: CryptoKeyPair,
  issuerKeys: CryptoKeyPair,
  days: number,
  extensions: Extension[],
): Promise<Certificate> {
  const expires = Date.now() + days * DAY
  const certificate = await X509CertificateGenerator.create(
    {
      serialNumber: `01${randomBytes(15).toString('hex')}`,
      subject,
      issuer,
      notBefore: new Date(Date.now() - DAY),
      notAfter: new Date(expires),
      publicKey: keys.publicKey,
      signingKey: issuerKeys.privateKey,
      signingAlgorithm: ALGORITHM,
      extensions,
    },
    webcrypto as Crypto,
  )
  const key = KeyObject.from(keys.privateKey as webcrypto.CryptoKey).export({ type: 'pkcs8', format: 'pem' })
  return { key: String(key), cert: certificate.toString('pem'), expires }
}

const createKeys = () => webcrypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify']) as Promise<CryptoKeyPair>

async function readKeys({ key }: Certificate, certificate: X509Certificate): Promise<CryptoKeyPair> {
  const der = Buffer.from(key.replace(/-----[^-]+-----|\s/g, ''), 'base64')
  const privateKey = (await webcrypto.subtle.importKey('pkcs8', der, ALGORITHM, false, ['sign'])) as CryptoKey
  return { privateKey, publicKey: await certificate.publicKey.export(ALGORITHM, ['verify'], webcrypto as Crypto) }
}

/** "Name constraints" (RFC 5280). Not critical, so phones that do not know every kind of rule still accept it. */
function homeNetworksOnly(): Extension {
  const domains = HOME_DOMAINS.map((domain) => der(0x30, der(0x82, [...Buffer.from(domain)])))
  const networks = HOME_NETWORKS.map(([address, mask]) => der(0x30, der(0x87, [...address, ...mask])))
  return new Extension('2.5.29.30', false, Uint8Array.from(der(0x30, der(0xa0, [...domains, ...networks].flat()))))
}

/** Only for contents below 128 bytes. */
const der = (tag: number, content: number[]) => [tag, content.length, ...content]

const isAddress = (name: string) => /^[\d.]+$/.test(name)

function bytes(address: string): number[] {
  return address.split('.').map(Number)
}
