import { SOUNDS, type SoundName, type Strike, secondsOf } from './sounds.ts'

/** The very same tick would get on the nerves after some hundred cards, so there are a few versions of every sound. */
export type Takes = Map<SoundName, AudioBuffer[]>

const TAKES = 4
const SAMPLE_RATE = 48_000
const ATTACK = 0.001
const SILENT = 0.001

export const between = (from: number, to: number) => from + Math.random() * (to - from)

let takes: Promise<Takes> | null = null

/** Beforehand and only once, so that playing a sound does not hold up the scanner. */
export function renderSounds(): Promise<Takes> {
  takes ??= renderAll()
  return takes
}

/** One after another, because all at once would hold up the page. */
async function renderAll(): Promise<Takes> {
  const all: Takes = new Map()
  for (const [name, strikes] of Object.entries(SOUNDS)) {
    const buffers: AudioBuffer[] = []
    for (let take = 0; take < TAKES; take++) buffers.push(await render(strikes))
    all.set(name as SoundName, buffers)
  }
  return all
}

function render(strikes: Strike[]): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(1, Math.ceil(secondsOf(strikes) * SAMPLE_RATE), SAMPLE_RATE)
  for (const strike of strikes) addStrike(context, strike)
  return context.startRendering()
}

function addStrike(context: OfflineAudioContext, { material, pitch, level, ring, at }: Strike): void {
  for (const tone of material.tones) {
    const frequency = pitch * tone.ratio
    const loudness = level * tone.level * between(0.8, 1.2)
    addTone(context, frequency, at, loudness * 0.7, ring * tone.ring)
    /** Nothing real is perfectly even, so a second tone close by makes the first one shimmer. */
    addTone(context, frequency + between(1, 3), at, loudness * 0.3, ring * tone.ring)
  }
  const { contact } = material
  const noise = new AudioBufferSourceNode(context, { buffer: noiseOf(context, contact.ring) })
  const color = new BiquadFilterNode(context, { type: 'bandpass', frequency: contact.pitch * between(0.85, 1.15) })
  noise.connect(color).connect(fading(context, at, level * contact.level, contact.ring))
  noise.start(at)
}

function addTone(context: OfflineAudioContext, frequency: number, at: number, level: number, ring: number): void {
  const oscillator = new OscillatorNode(context, { frequency })
  oscillator.connect(fading(context, at, level, ring))
  oscillator.start(at)
}

function fading(context: OfflineAudioContext, at: number, level: number, ring: number): GainNode {
  const node = new GainNode(context, { gain: 0 })
  node.gain.setValueAtTime(0, at)
  node.gain.linearRampToValueAtTime(level, at + ATTACK)
  node.gain.exponentialRampToValueAtTime(level * SILENT, at + ring)
  node.connect(context.destination)
  return node
}

function noiseOf(context: OfflineAudioContext, seconds: number): AudioBuffer {
  const buffer = context.createBuffer(1, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < samples.length; index++) samples[index] = between(-1, 1)
  return buffer
}
