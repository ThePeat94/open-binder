import { once } from 'node:events'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { request as startRequest } from 'node:https'
import { join } from 'node:path'
import { expect, goTo, test } from './fixtures.ts'

const CHECK_AGAIN = 'public, max-age=0'
const A_WEEK = 'public, max-age=604800'
const A_YEAR = 'public, max-age=31536000, immutable'

const HTML = 'text/html; charset=utf-8'
const JSON_TEXT = 'application/json; charset=utf-8'
const SCRIPT = /^(application|text)\/javascript; charset=utf-8$/

const PROTECTION = {
  'strict-transport-security': 'max-age=31536000',
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex',
  'content-security-policy': expect.stringContaining("default-src 'self'"),
}

const dist = join(import.meta.dirname, '..', 'dist')

test.skip(!process.env.NGINX_PATH, 'needs nginx')

test('nginx delivers every file as browsers need it', async ({ request }) => {
  const assets = await readdir(join(dist, 'assets'))
  const asset = (ending: string) => `/assets/${assets.find((name) => name.endsWith(ending))}`
  const files: [path: string, status: number, type: string | RegExp, caching: string | undefined][] = [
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
    ['/assets/gone.js', 404, HTML, undefined],
    ['/assets/', 404, HTML, undefined],
    ['/ocr/worker.min.js', 200, SCRIPT, A_WEEK],
    ['/ocr/eng.traineddata.gz', 200, 'application/gzip', A_WEEK],
    ['/ocr/gone.js', 404, HTML, undefined],
    ['/api/collections', 200, JSON_TEXT, 'no-store'],
    ['/api/unknown', 404, JSON_TEXT, 'no-store'],
  ]
  for (const [path, status, type, caching] of files) {
    const answer = await request.get(path)
    const { 'content-type': answeredType = '', 'cache-control': answeredCaching } = answer.headers()
    expect.soft([path, answer.status(), answeredCaching]).toEqual([path, status, caching])
    expect.soft(answeredType, path).toEqual(typeof type === 'string' ? type : expect.stringMatching(type))
    expect.soft(answer.headers(), path).toMatchObject(PROTECTION)
  }
})

test('nginx packs texts and leaves the packed files alone', async ({ request }) => {
  for (const path of ['/', '/sw.js', '/manifest.webmanifest', '/ocr/worker.min.js', '/api/sets']) {
    expect.soft((await request.get(path)).headers()['content-encoding'], path).toBe('gzip')
  }
  const behindProxy = await request.get('/', { headers: { via: '1.1 Caddy' } })
  expect(behindProxy.headers()['content-encoding']).toBe('gzip')

  const packed = await request.get('/ocr/eng.traineddata.gz')
  expect(packed.headers()['content-encoding']).toBeUndefined()
  expect((await packed.body()).equals(await readFile(join(dist, 'ocr', 'eng.traineddata.gz')))).toBe(true)
})

test('nginx asks again for a file and keeps it until it changes', async ({ request }) => {
  const { etag = '' } = (await request.get('/')).headers()
  expect((await request.get('/', { headers: { 'if-none-match': etag } })).status()).toBe(304)
  expect((await request.get('/', { headers: { 'if-none-match': '"other"' } })).status()).toBe(200)
})

test('an open app survives an update of the interface', async ({ page, app: _, dataDir }) => {
  const folder = join(dataDir, 'home')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
  await rename(join(folder, 'web'), join(folder, 'web-before'))
  await mkdir(join(folder, 'web'))
  await writeFile(join(folder, 'web', 'index.html'), 'The next version')
  await goTo(page, 'Decks')
  await expect(page.getByRole('button', { name: 'Create deck' }).first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('The next version')).toBeVisible()
})

test('large lists reach the program, larger ones do not', async ({ request }) => {
  const send = (megabytes: number) =>
    request.post('/api/entries/import/preview', {
      data: { text: 'x'.repeat(megabytes * 1024 * 1024), to: null, folders: null, onlyMissing: true },
    })
  expect((await send(10)).headers()['content-type']).toBe(JSON_TEXT)
  expect((await send(21)).status()).toBe(413)
})

test.describe('with a key', () => {
  test.use({ args: ['--hosted'], ignoreHTTPSErrors: true })

  test('a large request without the key is refused before it has arrived', async ({ request, app }) => {
    const address = '/api/entries/import/preview'
    const answer = await request.post(address, { data: { text: 'x'.repeat(15 * 1024 * 1024) } })
    expect([answer.status(), await answer.json()]).toEqual([401, { error: { id: 'notConnected' } }])

    const announced = startRequest(app.address + address, {
      method: 'POST',
      headers: { 'content-length': 15 * 1024 * 1024 },
      rejectUnauthorized: false,
    })
    announced.flushHeaders()
    const [{ statusCode }] = await once(announced, 'response')
    announced.destroy()
    expect(statusCode).toBe(401)
  })

  test('the key is in no log', async ({ page, app: _, dataDir }) => {
    const key = (await readFile(join(dataDir, 'access-key.txt'), 'utf8')).trim()
    await page.goto(`/?key=${key}`)
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    await page.goto('/assets/gone.js')
    const files = await readdir(join(dataDir, 'home'))
    const logs = files.filter((name) => name.endsWith('.log'))
    expect(logs).toContain('error.log')
    for (const name of logs) expect(await readFile(join(dataDir, 'home', name), 'utf8')).not.toContain(key)
  })

  test('a web server that logs every address does not learn the key from the link', async ({
    page,
    request,
    app: _,
    dataDir,
  }) => {
    const folder = join(dataDir, 'home')
    const read = (name: string) => readFile(join(folder, name), 'utf8')
    await writeFile(join(folder, 'nginx-app.conf'), (await read('nginx-app.conf')).replace('access_log off;', ''))
    process.kill(Number(await read('pid')), 'SIGHUP')
    await expect
      .poll(async () => {
        await request.get('/icon.svg')
        return read('access.log')
      })
      .toContain('/icon.svg')

    const key = (await readFile(join(dataDir, 'access-key.txt'), 'utf8')).trim()
    await page.goto(`/#key=${key}`)
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    const log = await read('access.log')
    expect(log).toContain('POST /api/connection')
    expect(log).not.toContain(key)
  })
})
