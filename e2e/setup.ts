import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from './app.ts'
import { SAMPLE_CARDS } from './cards.ts'
import { buildPrograms, createDatabase, dropDatabases, startProgram } from './program.ts'
import { createScryfall } from './scryfall.ts'
import { startUpstream } from './upstream.ts'

/** Builds the program and prepares the databases that the tests copy. */
export default async function setUp(): Promise<() => Promise<void>> {
  if (!process.env.E2E_DATABASE_URL) {
    throw new Error('Set E2E_DATABASE_URL to a PostgreSQL server on which the tests may create databases.')
  }
  const directory = await mkdtemp(join(tmpdir(), 'deck-tracker-e2e-'))
  await buildPrograms(directory)
  const empty = await createDatabase()
  await (await startProgram({ database: empty })).stop()

  const withCards = await createDatabase(empty)
  const scryfall = createScryfall(SAMPLE_CARDS)
  const upstream = await startUpstream(scryfall.answer)
  const app = createApp(await startProgram({ database: withCards, upstream: upstream.url }), scryfall)
  await app.loadCards()
  await app.stop()
  await upstream.stop()

  Object.assign(process.env, { E2E_EMPTY: empty, E2E_WITH_CARDS: withCards })
  return async () => {
    await dropDatabases(empty, withCards)
    await rm(directory, { recursive: true })
  }
}
