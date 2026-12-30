type Tone = {
  /** Of the pitch of the strike. Real things do not have whole multiples like a string or a flute. */
  ratio: number
  level: number
  /** How long it can be heard, as a share of the lowest tone. High tones fade first. */
  ring: number
}

export type Material = {
  tones: Tone[]
  /** The noise of the moment in which two things touch, with its length in seconds. */
  contact: { pitch: number; level: number; ring: number }
}

export const PAPER: Material = {
  tones: [
    { ratio: 1, level: 0.35, ring: 1 },
    { ratio: 2.13, level: 0.25, ring: 0.7 },
    { ratio: 3.47, level: 0.12, ring: 0.4 },
  ],
  contact: { pitch: 2600, level: 1, ring: 0.045 },
}

export const WOOD: Material = {
  tones: [
    { ratio: 1, level: 0.8, ring: 1 },
    { ratio: 2.57, level: 0.4, ring: 0.5 },
    { ratio: 4.62, level: 0.15, ring: 0.25 },
  ],
  contact: { pitch: 1800, level: 0.3, ring: 0.015 },
}

export const GLASS: Material = {
  tones: [
    { ratio: 1, level: 0.8, ring: 1 },
    { ratio: 2.32, level: 0.5, ring: 0.65 },
    { ratio: 4.25, level: 0.28, ring: 0.35 },
    { ratio: 6.63, level: 0.1, ring: 0.17 },
  ],
  contact: { pitch: 5200, level: 0.25, ring: 0.012 },
}

export const BELL: Material = {
  tones: [
    { ratio: 1, level: 0.8, ring: 1 },
    { ratio: 2.76, level: 0.4, ring: 0.6 },
    { ratio: 5.4, level: 0.18, ring: 0.27 },
  ],
  contact: { pitch: 6000, level: 0.2, ring: 0.01 },
}
