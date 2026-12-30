import { once } from 'node:events'
import { readdir, readFile } from 'node:fs/promises'
import { request as startRequest } from 'node:https'
import { join } from 'node:path'
import { expect, test } from './fixtures.ts'

const CHECK_AGAIN = 'public, max-age=0'
const A_WEEK = 'public, max-age=604800'
const A_YEAR = 'public, max-age=31536000, immutable'

const HTML = 'text/html; charset=utf-8'
const JSON_TEXT = 'application/json; charset=utf-8'
const SCRIPT = 'text/javascript; charset=utf-8'

const PROTECTION = {
  'strict-transport-security': 'max-age=31536000',
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex',
  'content-security-policy': expect.stringContaining("default-src 'self'"),
}

const dist = join(import.meta.dirname, '..', 'dist')

test.skip(!process.env.CADDY_PATH, 'needs Caddy')

test('Caddy delivers every file as browsers need it', async ({ request }) => {
  const assets = await readdir(join(dist, 'assets'))
  const asset = (ending: string) => `/assets/${assets.find((name) => name.endsWith(ending))}`
  const files: [path: string, status: number, type: string | undefined, caching: string | undefined][] = [
    ['/', 200, HTML, CHECK_AGAIN],
    ['/index.html', 200, HTML, CHECK_AGAIN],
    ['/decks/7?tab=stats', 200, HTML, CHECK_AGAIN],
    ['/unknown.js', 200, HTML, CHECK_AGAIN],
    ['/offline.html', 200, HTML, CHECK_AGAIN],
    ['/sw.js', 200, SCRIPT, CHECK_AGAIN],
    ['/manifest.webmanifest', 200, 'application/manifest+json', CHECK_AGAIN],
    ['/icon-192.png', 200, 'image/png', CHECK_AGAIN],
    ['/licenses.md', 200, 'text/markdown; charset=utf-8', CHECK_AGAIN],
    [asset('.js'), 200, SCRIPT, A_YEAR],
    [asset('.css'), 200, 'text/css; charset=utf-8', A_YEAR],
    [asset('.woff2'), 200, 'font/woff2', A_YEAR],
    ['/assets/gone.js', 404, undefined, undefined],
    ['/assets/', 404, undefined, undefined],
    ['/ocr/worker.min.js', 200, SCRIPT, A_WEEK],
    ['/ocr/eng.traineddata.gz', 200, 'application/gzip', A_WEEK],
    ['/ocr/gone.js', 404, undefined, undefined],
    ['/api/collections', 200, JSON_TEXT, 'no-store'],
    ['/api/unknown', 404, JSON_TEXT, 'no-store'],
  ]
  for (const [path, status, type, caching] of files) {
    const answer = await request.get(path)
    const { 'content-type': answeredType, 'cache-control': answeredCaching } = answer.headers()
    expect.soft([path, answer.status(), answeredType, answeredCaching]).toEqual([path, status, type, caching])
    expect.soft(answer.headers(), path).toMatchObject(PROTECTION)
  }
})

test('Caddy packs texts and leaves the packed files alone', async ({ request }) => {
  for (const path of ['/', '/sw.js', '/manifest.webmanifest', '/ocr/worker.min.js', '/api/sets']) {
    expect.soft((await request.get(path)).headers()['content-encoding'], path).toBe('gzip')
  }
  const behindProxy = await request.get('/', { headers: { via: '1.1 Caddy' } })
  expect(behindProxy.headers()['content-encoding']).toBe('gzip')

  const packed = await request.get('/ocr/eng.traineddata.gz')
  expect(packed.headers()['content-encoding']).toBeUndefined()
  expect((await packed.body()).equals(await readFile(join(dist, 'ocr', 'eng.traineddata.gz')))).toBe(true)
})

test('Caddy asks again for a file and keeps it until it changes', async ({ request }) => {
  const { etag = '' } = (await request.get('/')).headers()
  expect((await request.get('/', { headers: { 'if-none-match': etag } })).status()).toBe(304)
  expect((await request.get('/', { headers: { 'if-none-match': '"other"' } })).status()).toBe(200)
})

test('large requests reach the program, larger ones do not', async ({ request }) => {
  const send = (megabytes: number) =>
    request.post('/api/entries/import/preview', {
      data: { text: '', to: null, folders: null, onlyMissing: true, ignored: 'x'.repeat(megabytes * 1024 * 1024) },
    })
  expect((await send(10)).headers()['content-type']).toBe(JSON_TEXT)
  expect((await send(21)).status()).toBe(413)
})

test.describe('with a key', () => {
  test.use({ args: ['--hosted'], ignoreHTTPSErrors: true })

  test('a large request without the key is refused before it has arrived', async ({ request, app }) => {
    const address = '/api/entries/import/preview'
    const size = 15 * 1024 * 1024
    const answer = await request.post(address, { data: { text: 'x'.repeat(size) } })
    expect([answer.status(), await answer.json()]).toEqual([401, { error: { id: 'notConnected' } }])

    const slow = startRequest(app.address + address, {
      method: 'POST',
      headers: { 'content-length': size },
      rejectUnauthorized: false,
    })
    const sending = setInterval(() => slow.write('x'.repeat(1024)), 20)
    const [{ statusCode }] = await once(slow, 'response')
    clearInterval(sending)
    slow.destroy()
    expect(statusCode).toBe(401)
  })

  const logOf = (dataDir: string, name: string) => readFile(join(dataDir, 'home', name), 'utf8')
  const keyOf = async (dataDir: string) => (await readFile(join(dataDir, 'access-key.txt'), 'utf8')).trim()

  test('an old link leaves its key in no log', async ({ page, request, app, dataDir }) => {
    const key = await keyOf(dataDir)
    await page.goto(`/?key=${key}`)
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    await app.stopProgram()
    const failed = await request.get(`/api/collections?key=${key}`, { headers: { referer: `/?key=${key}` } })
    expect(failed.status()).toBe(502)
    await expect.poll(() => logOf(dataDir, 'caddy.log')).toContain('/api/collections')
    expect(await logOf(dataDir, 'caddy.log')).not.toContain(key)
  })

  test('a web server that logs every address does not learn the key from the link', async ({
    page,
    app: _,
    dataDir,
  }) => {
    const key = await keyOf(dataDir)
    await page.goto(`/#key=${key}`)
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    await expect.poll(() => logOf(dataDir, 'access.log')).toContain('/api/connection')
    expect(await logOf(dataDir, 'access.log')).not.toContain(key)
  })
})
