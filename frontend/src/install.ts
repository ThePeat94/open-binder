import { useSyncExternalStore } from 'react'
import { isHosted } from './isHosted.ts'

type InstallPrompt = Event & { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** `isTrusted` stays null until the browser has checked the connection. */
type Install = { isInstalled: boolean; isTrusted: boolean | null; prompt: InstallPrompt | null }

const APP_WINDOW = '(display-mode: standalone)'

let state: Install = { isInstalled: matchMedia(APP_WINDOW).matches, isTrusted: null, prompt: null }
const listeners = new Set<() => void>()

function update(change: Partial<Install>): void {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}

/** Has to run early, because the browser offers the installation only once. */
export function prepareInstall(): void {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    update({ prompt: event as InstallPrompt })
  })
  addEventListener('appinstalled', () => update({ isInstalled: true, prompt: null }))
  if (!import.meta.env.PROD) return
  if (!navigator.serviceWorker) {
    update({ isTrusted: isHosted })
    return
  }
  /** Browsers refuse this while they do not trust the certificate, even when the person has skipped the warning. */
  navigator.serviceWorker.register('/sw.js').then(
    () => update({ isTrusted: true }),
    () => update({ isTrusted: isHosted }),
  )
}

export const useInstall = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )

export async function install({ prompt }: Install): Promise<void> {
  if (!prompt) return
  await prompt.prompt()
  update({ prompt: null })
}
