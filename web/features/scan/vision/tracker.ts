/** So long a card has to be out of sight before it counts as a new one. */
const FORGET_AFTER = 700
/** Reading the small print can take longer than that, so a single blurred image afterwards must not be enough. */
const FORGET_IMAGES = 3

export type Tracker = {
  /** Call for every camera image with the surely recognised card, or null. True means: this card is new. */
  see(card: string | null, time: number): boolean
  /** The card that lies in front of the camera and was already reported. */
  readonly current: string | null
  reset(): void
}

/** Reports every card once, no matter how long it stays in view. */
export function createTracker(neededImages = 2): Tracker {
  let current: string | null = null
  let lastSeen = 0
  let missedImages = 0
  let candidate: string | null = null
  let confirmations = 0

  const reset = () => {
    current = null
    candidate = null
    confirmations = 0
  }

  return {
    get current() {
      return current
    },
    reset,
    see(card, time) {
      if (current && card === current) {
        lastSeen = time
        missedImages = 0
        candidate = null
        confirmations = 0
        return false
      }
      missedImages++
      if (time - lastSeen > FORGET_AFTER && missedImages >= FORGET_IMAGES) current = null
      confirmations = card !== null && card === candidate ? confirmations + 1 : 1
      candidate = card
      if (card === null || confirmations < neededImages) return false
      current = card
      lastSeen = time
      missedImages = 0
      candidate = null
      confirmations = 0
      return true
    },
  }
}
