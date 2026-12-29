import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const CERTIFICATE = '-x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost'

export type Certificate = { key: string; cert: string }

/** Stands in for the one that a server on the internet has. */
export function createCertificate(directory: string): Certificate {
  const keyFile = join(directory, 'made-up-tls.txt')
  const cert = execFileSync('openssl', ['req', ...CERTIFICATE.split(' '), '-keyout', keyFile], { stdio: 'pipe' })
  return { key: readFileSync(keyFile, 'utf8'), cert: String(cert) }
}
