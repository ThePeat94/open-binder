import { send } from './request.ts'

/** Why the key in the link was not accepted. */
export let linkError: Error | null = null

export async function connect(key: string): Promise<void> {
  linkError = null
  await send('POST', '/api/connection', { key })
}

/**
 * The link from the QR code brings the key along. Browsers never send what is behind `#`, so it gets into no log. Older
 * links have `?key=` instead. The key must stay neither in the address nor behind the back button.
 */
export async function connectWithLink(): Promise<void> {
  // In a tab that already shows the app, such a link only changes the address.
  addEventListener('hashchange', () => location.hash.startsWith('#key=') && location.reload())
  const address = new URL(location.href)
  const key = new URLSearchParams(address.hash.slice(1)).get('key') ?? address.searchParams.get('key')
  if (key === null) return
  address.hash = ''
  address.searchParams.delete('key')
  history.replaceState(null, '', address)
  await connect(key).catch((error: Error) => {
    linkError = error
  })
}
