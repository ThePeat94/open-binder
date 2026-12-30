import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, open, readFile, writeFile } from 'node:fs/promises'
import { type AddressInfo, connect, createServer } from 'node:net'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { Certificate } from './certificate.ts'

const frontend = join(import.meta.dirname, '..')

/** Delivers the built interface with the rules of the image. Only here, it also logs every address. */
export async function startCaddy(program: string, folder: string, certificate?: Certificate) {
  await mkdir(folder)
  if (certificate) await writeFile(join(folder, 'tls.txt'), certificate.cert + certificate.key)
  const port = await findPort()
  const changes = {
    ':8080 {': `:${port} {
      bind 127.0.0.1
      ${certificate ? `tls ${folder}/tls.txt ${folder}/tls.txt` : ''}
      log {
        output file ${folder}/access.log
      }`,
    '/srv': join(frontend, 'dist'),
    'deck-tracker-api:4602': new URL(program).host,
  }
  let config = await readFile(join(frontend, 'Caddyfile'), 'utf8')
  for (const [rule, change] of Object.entries(changes)) {
    if (!config.includes(rule)) throw new Error(`The Caddyfile has no "${rule}" any more`)
    config = config.replace(rule, () => change)
  }
  await writeFile(join(folder, 'Caddyfile'), config)
  const log = await open(join(folder, 'caddy.log'), 'w')
  const caddy = spawn(String(process.env.CADDY_PATH), ['run', '--config', join(folder, 'Caddyfile')], {
    env: { ...process.env, XDG_DATA_HOME: folder, XDG_CONFIG_HOME: folder },
    stdio: ['ignore', log.fd, log.fd],
  })
  const ended = once(caddy, 'close')
  await log.close()
  while (!(await isListening(port))) {
    if (caddy.exitCode !== null) {
      throw new Error(`Caddy does not start: ${await readFile(join(folder, 'caddy.log'), 'utf8')}`)
    }
    await wait(20)
  }
  const stop = async () => {
    // Otherwise it waits until the browser has closed every connection.
    caddy.kill('SIGKILL')
    await ended
  }
  return { address: `${certificate ? 'https' : 'http'}://127.0.0.1:${port}`, stop }
}

async function findPort(): Promise<number> {
  const server = createServer()
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

const isListening = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('error', () => resolve(false))
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
  })
