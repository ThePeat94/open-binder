import { BELL, GLASS, type Material, PAPER, WOOD } from './materials.ts'

/** Times in seconds, `pitch` in hertz. A phone hardly plays anything below 400. */
export type Strike = { material: Material; pitch: number; level: number; ring: number; at: number }

/** The value of a card is heard after its tick. */
const AFTER_TICK = 0.08
const [ROOT, FIFTH, OCTAVE] = [1480, 2217, 2960]

/** One strike more for every range of value, because that is easier to tell apart than pitch or loudness. */
export const SOUNDS = {
  scan: [
    { material: PAPER, pitch: 1150, level: 0.55, ring: 0.05, at: 0 },
    { material: PAPER, pitch: 1420, level: 0.25, ring: 0.045, at: 0.016 },
  ],
  question: [
    { material: WOOD, pitch: 760, level: 0.24, ring: 0.12, at: 0 },
    { material: WOOD, pitch: 910, level: 0.24, ring: 0.12, at: 0.13 },
  ],
  good: [{ material: GLASS, pitch: ROOT, level: 0.24, ring: 0.42, at: AFTER_TICK }],
  better: [
    { material: BELL, pitch: ROOT, level: 0.24, ring: 0.6, at: AFTER_TICK },
    { material: BELL, pitch: FIFTH, level: 0.28, ring: 0.65, at: AFTER_TICK + 0.14 },
  ],
  best: [
    { material: BELL, pitch: ROOT, level: 0.24, ring: 0.8, at: AFTER_TICK },
    { material: BELL, pitch: FIFTH, level: 0.28, ring: 0.85, at: AFTER_TICK + 0.11 },
    { material: BELL, pitch: OCTAVE, level: 0.34, ring: 0.9, at: AFTER_TICK + 0.22 },
  ],
} satisfies Record<string, Strike[]>

export type SoundName = keyof typeof SOUNDS

export const secondsOf = (strikes: Strike[]) => Math.max(...strikes.map(({ at, ring }) => at + ring))
