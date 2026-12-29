import { send } from './request.ts'

/** Why the key in the link was not accepted. */
export let linkError: Error | null = null

export async function connect(key: string): Promise<void> {
  linkError = null
  await send('POST', '/api/connection', { key })
}

/** The link from the QR code brings the key along. It must stay neither in the address nor in the history. */
export async function connectWithLink(): Promise<void> {
  const address = new URL(location.href)
  const key = address.searchParams.get('key')
  if (key === null) return
  address.searchParams.delete('key')
  history.replaceState(null, '', address)
  await connect(key).catch((error: Error) => {
    linkError = error
  })
}
