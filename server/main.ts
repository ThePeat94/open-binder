import { dirname, join } from 'node:path'
import QRCode from 'qrcode'
import { loadAccessKey } from './access.ts'
import { buildApp } from './app.ts'
import { createBackfill } from './backfill.ts'
import { openDb } from './db.ts'
import { createImporter } from './import.ts'
import { loadPhoneSetup, localNames } from './phone.ts'
import { createArtworkIndex } from './scan/artworks.ts'

const root = join(import.meta.dirname, '..')
const port = Number(process.env.PORT ?? 4600)
const phonePort = Number(process.env.PHONE_PORT ?? 4643)
const HOUR = 60 * 60 * 1000

const dbPath = process.env.DB_PATH ?? join(root, 'data', 'cards.db')
const isHosted = process.argv.includes('--hosted')

const db = openDb(dbPath)
const importer = createImporter(db)
const artworks = createArtworkIndex(db)
const options = { db, importer, backfill: createBackfill(db), artworks, webRoot: join(root, 'dist') }

const access = isHosted ? { isHosted, accessKey: loadAccessKey(join(dirname(dbPath), 'access-key.txt')) } : {}
await buildApp({ ...options, ...access }).listen({ port, host: '127.0.0.1' })
console.log(`\nDeck Tracker is running at http://localhost:${port}`)

async function refresh(): Promise<void> {
  await importer.refresh()
  await artworks.resume()
}
void refresh()
setInterval(() => void refresh(), HOUR)

if (process.argv.includes('--phone')) {
  const { accessKey, addresses, https } = await loadPhoneSetup(join(root, 'data', 'phone'))
  await buildApp({ ...options, https, accessKey }).listen({ port: phonePort, host: '0.0.0.0' })
  const [main, ...others] = [...addresses, ...localNames()].map((address) => `https://${address}:${phonePort}`)
  if (main) {
    console.log(`\nScan with your phone on the same Wi-Fi:\n`)
    console.log(await QRCode.toString(`${main}/?key=${accessKey}`, { type: 'terminal', small: true }))
    console.log(`Or open: ${main}\nKey: ${accessKey}`)
    console.log('Install as an app: on the phone under Cards, Filters, at the very bottom.')
    if (others.length) console.log(`If that does not work, try: ${others.join(', ')}`)
  } else {
    console.log('No network connection found. Connect the computer to the Wi-Fi and start again.')
  }
}
