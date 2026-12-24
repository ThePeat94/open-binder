import { DatabaseSync } from 'node:sqlite'

/** Copies a database while an app is using it. Copying only the file could catch it halfway through a change. */
const [from, to] = process.argv.slice(2)
if (!from || !to) throw new Error('Usage: node server/copyDb.ts <from> <to>')
const db = new DatabaseSync(from, { readOnly: true })
db.exec('PRAGMA busy_timeout = 10000')
db.prepare('VACUUM INTO ?').run(to)
db.close()
