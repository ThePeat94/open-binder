import { execFile, spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = join(import.meta.dirname, '..')
const programs = () => String(process.env.E2E_PROGRAMS)

export async function buildPrograms(directory: string): Promise<void> {
  await run('go', ['build', '-o', `${directory}/`, './cmd/deck-tracker', './cmd/testdb'], {
    cwd: join(root, 'backend'),
  })
  process.env.E2E_PROGRAMS = directory
}

const testdb = async (...args: string[]) => (await run(join(programs(), 'testdb'), args)).stdout.trim()

/** A copy of the template, or an empty database. */
export const createDatabase = (...template: string[]) => testdb('create', ...template)
export const runSql = (database: string, sql: string) => testdb('run', database, sql)
export const dropDatabases = (...databases: string[]) => testdb('drop', ...databases)

export type Program = {
  address: string
  /** Only with `--phone`. */
  phoneAddress: string
  stop: () => Promise<void>
}

type Options = { database: string; upstream?: string; dataDir?: string; args?: string[] }

export async function startProgram({ database, upstream = '', dataDir = '', args = [] }: Options): Promise<Program> {
  const databaseURL = new URL(database)
  databaseURL.searchParams.set('pool_max_conns', '4')
  const program = spawn(join(programs(), 'deck-tracker'), ['serve', ...args], {
    env: {
      DATABASE_URL: databaseURL.href,
      DATA_DIR: dataDir,
      PORT: '0',
      PHONE_PORT: '0',
      WEB_ROOT: join(root, 'dist'),
      UPSTREAM_URL: upstream,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const ended = new Promise<void>((resolve) => program.once('close', () => resolve()))
  const stop = () => {
    program.kill()
    return ended
  }
  const [address, phoneAddress] = [Promise.withResolvers<string>(), Promise.withResolvers<string>()]
  if (!args.includes('--phone')) phoneAddress.resolve('')
  createInterface(program.stdout).on('line', (line) => {
    const [, key, value] = /\b(address|phoneAddress)=(\S+)/.exec(line) ?? []
    if (key && value) (key === 'address' ? address : phoneAddress).resolve(value)
    if (line.includes('level=ERROR')) console.error(line)
  })
  const failed = ended.then(() => {
    throw new Error('The program ended before it could answer.')
  })
  failed.catch(() => {})
  const addresses = Promise.all([address.promise, phoneAddress.promise])
  const [home, phone] = await Promise.race([addresses, failed])
  return { address: home, phoneAddress: phone, stop }
}
