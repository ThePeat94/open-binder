import { readFileSync } from 'node:fs'
import QRCode from 'qrcode'
import { accessKeyPath } from './paths.ts'

/** Shows the link that connects a device with a hosted app. */
const domain = process.argv[2] ?? process.env.DOMAIN
if (!domain) throw new Error('Usage: node server/link.ts <domain>')
const link = `https://${domain}/?key=${readFileSync(accessKeyPath, 'utf8').trim()}`
console.log(await QRCode.toString(link, { type: 'terminal', small: true }))
console.log(`${link}\nWhoever has this link can see and change your collection.`)
