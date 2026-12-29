import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { localAddresses } from './phone.ts'

const [networkAddress] = localAddresses()

let directory: string
let app: ChildProcess

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'deck-tracker-main-'))
})
afterEach(() => {
  app.kill('SIGKILL')
  rmSync(directory, { recursive: true })
})

async function findFreePort(): Promise<number> {
  const server = createServer().listen(0)
  await once(server, 'listening')
  const { port } = server.address() as { port: number }
  server.close()
  return port
}

/** Starts the app like a container does and returns its port. */
async function start(...args: string[]): Promise<number> {
  const port = await findFreePort()
  const env = { ...process.env, PORT: `${port}`, DB_PATH: join(directory, 'cards.db'), LISTEN_ADDRESS: '0.0.0.0' }
  app = spawn(process.execPath, [join(import.meta.dirname, 'main.ts'), ...args], { env })
  await once(app.stdout as NonNullable<ChildProcess['stdout']>, 'data')
  return port
}

const statusAt = async (address: string, port: number) => (await fetch(`http://${address}:${port}/api/cards`)).status

it.skipIf(!networkAddress)('is only reachable from the network when it asks for the key', async () => {
  const port = await start()
  expect(await statusAt('127.0.0.1', port)).toBe(200)
  await expect(statusAt(networkAddress as string, port)).rejects.toThrow('fetch failed')
  app.kill()
  await once(app, 'exit')
  expect(await statusAt(networkAddress as string, await start('--hosted'))).toBe(401)
})

it('ends by itself when it is told to stop', async () => {
  await start('--hosted')
  app.kill('SIGTERM')
  expect(await once(app, 'exit')).toEqual([0, null])
})
