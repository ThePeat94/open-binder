import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'

export const HEADERS = { 'User-Agent': 'MtgDeckTracker/0.1', Accept: 'application/json;q=0.9,*/*;q=0.8' }

/** Requests files of one service, which is named in every error message. */
export function createDownloader(service: string, fetchImpl: typeof fetch) {
  async function request(url: string): Promise<Response> {
    const response = await fetchImpl(url, { headers: HEADERS })
    if (!response.ok) throw new Error(`${service} antwortet mit Status ${response.status}.`)
    return response
  }

  return {
    request,
    /** Streams a file, unpacked when it is a gzip file. */
    async open(url: string, onBytes: (received: number, size: number | null) => void = () => {}): Promise<Readable> {
      const { body, headers } = await request(url)
      if (!body) throw new Error(`Der Download von ${service} war leer.`)
      const size = Number(headers.get('content-length')) || null
      return gunzipIfNeeded(trackBytes(body, (received) => onBytes(received, size)))
    },
    describeError(cause: unknown): string {
      if (cause instanceof TypeError && cause.message === 'fetch failed') {
        return `${service} ist nicht erreichbar. Prüfe die Internetverbindung.`
      }
      return cause instanceof Error ? cause.message : String(cause)
    },
  }
}

async function* trackBytes(body: ReadableStream<Uint8Array>, onBytes: (total: number) => void) {
  let total = 0
  for await (const chunk of body) {
    total += chunk.byteLength
    onBytes(total)
    yield chunk
  }
}

async function gunzipIfNeeded(source: AsyncGenerator<Uint8Array>): Promise<Readable> {
  let head = Buffer.alloc(0)
  while (head.length < 2) {
    const { value, done } = await source.next()
    if (done) break
    head = Buffer.concat([head, value])
  }
  const whole = Readable.from(
    (async function* () {
      yield head
      yield* source
    })(),
  )
  if (head[0] !== 0x1f || head[1] !== 0x8b) return whole
  const gunzip = createGunzip()
  whole.on('error', (cause) => gunzip.destroy(cause))
  return whole.pipe(gunzip)
}
