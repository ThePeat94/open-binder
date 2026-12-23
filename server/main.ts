import { join } from 'node:path'
import QRCode from 'qrcode'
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

const db = openDb(process.env.DB_PATH ?? join(root, 'data', 'cards.db'))
const importer = createImporter(db)
const artworks = createArtworkIndex(db)
const options = { db, importer, backfill: createBackfill(db), artworks, webRoot: join(root, 'dist') }

await buildApp(options).listen({ port, host: '127.0.0.1' })
console.log(`\nDeck Tracker läuft auf http://localhost:${port}`)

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
    console.log(`\nMit dem Handy im selben WLAN scannen:\n`)
    console.log(await QRCode.toString(`${main}/?key=${accessKey}`, { type: 'terminal', small: true }))
    console.log(`Oder öffnen: ${main}\nSchlüssel: ${accessKey}`)
    console.log('Als App installieren: auf dem Handy unter Karten, Filter, ganz unten.')
    if (others.length) console.log(`Klappt das nicht, probiere: ${others.join(', ')}`)
  } else {
    console.log('Keine Netzwerkverbindung gefunden. Verbinde den Rechner mit dem WLAN und starte neu.')
  }
}
