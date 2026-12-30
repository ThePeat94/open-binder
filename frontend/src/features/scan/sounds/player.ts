import { mayRing, type Ringing, type ValueSound } from './choice.ts'
import { between, renderSounds, type Takes } from './render.ts'

export type Player = ReturnType<typeof createPlayer>

const FADE_OUT = 0.03

/** Null when the browser has no sound. */
export function openPlayer(): Player | null {
  try {
    /** Without this, Safari would stop music that is playing. */
    const { audioSession } = navigator as { audioSession?: { type: string } }
    if (audioSession) audioSession.type = 'ambient'
    return createPlayer(new AudioContext())
  } catch {
    return null
  }
}

/** What cannot be heard at once is left out, because later it would belong to the wrong card. */
function createPlayer(context: AudioContext) {
  let takes: Takes | undefined
  let ringing: (Ringing & { volume: GainNode }) | null = null

  const prepare = async () => {
    takes = await renderSounds()
  }
  prepare().catch((error) => console.warn('The sounds are not ready.', error))

  /** Browsers allow sound only after a touch, and a phone call can end it. */
  const wake = () => {
    if (context.state !== 'running') context.resume().catch(() => {})
  }
  document.addEventListener('click', wake)

  const start = (sound: 'scan' | 'question' | ValueSound): GainNode | null => {
    const versions = takes?.get(sound)
    if (!versions || context.state !== 'running') return null
    const buffer = versions[Math.floor(Math.random() * versions.length)]
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: between(0.985, 1.015) })
    const volume = new GainNode(context, { gain: between(0.85, 1) })
    source.connect(volume).connect(context.destination)
    source.start()
    return volume
  }

  return {
    play(sound: 'scan' | 'question'): void {
      start(sound)
    },
    ring(sound: ValueSound): void {
      const now = context.currentTime
      if (!mayRing(sound, ringing, now)) return
      const volume = start(sound)
      if (!volume) return
      ringing?.volume.gain.setTargetAtTime(0, now, FADE_OUT)
      ringing = { sound, since: now, volume }
    },
    close(): void {
      document.removeEventListener('click', wake)
      context.close().catch(() => {})
    },
  }
}
