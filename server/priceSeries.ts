/** What a card costs from this day on, in cents. `null` means it has no price. */
export type PriceChange = { day: number; cents: number | null }

const DAY = 24 * 60 * 60 * 1000

export const toDay = (date: string | Date) => Math.floor(new Date(date).getTime() / DAY)
export const toDate = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
export const toCents = (price: number | null) => (price === null ? null : Math.round(price * 100))

/**
 * Stores each change as two varints: days since the previous change and the difference in price. That takes about
 * two bytes, while a table row per change would need sixteen.
 */
export function packPrices(changes: PriceChange[]): Uint8Array | null {
  if (!changes.length) return null
  const bytes: number[] = []
  let day = 0
  let value = 0
  for (const change of changes) {
    const next = change.cents === null ? 0 : change.cents + 1
    pushVarint(bytes, change.day - day)
    pushVarint(bytes, next >= value ? (next - value) * 2 : (value - next) * 2 - 1)
    day = change.day
    value = next
  }
  return Uint8Array.from(bytes)
}

export function unpackPrices(bytes: Uint8Array | null): PriceChange[] {
  const changes: PriceChange[] = []
  let position = 0
  const readVarint = (source: Uint8Array) => {
    let result = 0
    for (let factor = 1; ; factor *= 128) {
      const byte = source[position++] ?? 0
      result += (byte & 127) * factor
      if (byte < 128) return result
    }
  }
  let day = 0
  let value = 0
  while (bytes && position < bytes.length) {
    day += readVarint(bytes)
    const difference = readVarint(bytes)
    value += difference % 2 ? -(difference + 1) / 2 : difference / 2
    changes.push({ day, cents: value === 0 ? null : value - 1 })
  }
  return changes
}

function pushVarint(bytes: number[], value: number): void {
  let rest = value
  while (rest >= 128) {
    bytes.push((rest % 128) + 128)
    rest = Math.floor(rest / 128)
  }
  bytes.push(rest)
}

/** Sets the price from a day on. Anything known for this day or later is dropped. */
export function appendPrice(changes: PriceChange[], day: number, cents: number | null): PriceChange[] {
  const earlier = changes.filter((change) => change.day < day)
  const previous = earlier.at(-1)?.cents ?? null
  return cents === previous ? earlier : [...earlier, { day, cents }]
}

/** The price on each of the given days, which must be in ascending order. */
export function pricesOn(changes: PriceChange[], days: number[]): (number | null)[] {
  let next = 0
  let cents: number | null = null
  return days.map((day) => {
    for (let change = changes[next]; change && change.day <= day; change = changes[++next]) cents = change.cents
    return cents
  })
}
