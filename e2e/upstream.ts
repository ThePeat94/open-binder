import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { pipeline } from 'node:stream/promises'

export const offline: typeof fetch = async () => {
  throw new TypeError('fetch failed')
}

/** Stands in for the internet: the program sends every request here, with the real host in front of the path. */
export async function startUpstream(answer: typeof fetch): Promise<{ url: string; stop: () => Promise<void> }> {
  const server = createServer(async (request, response) => {
    try {
      const { status, headers, body } = await answer(`https:/${request.url}`)
      response.writeHead(status, Object.fromEntries(headers))
      await pipeline(body ?? [], response)
    } catch {
      response.destroy()
    }
  })
  await once(server.listen(0, '127.0.0.1'), 'listening')
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: async () => {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

/** Sends a part of the text, and the rest once `isFinished` has resolved. */
export function answerInParts(text: string, share: number, isFinished: Promise<void>): Response {
  const bytes = Buffer.from(text)
  const first = Math.round(bytes.length * share)
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(bytes.subarray(0, first))
      await isFinished
      controller.enqueue(bytes.subarray(first))
      controller.close()
    },
  })
  return new Response(body, { headers: { 'content-length': String(bytes.length) } })
}
