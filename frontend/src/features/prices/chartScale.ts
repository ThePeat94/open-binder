export type ChartPoint = { x: number; y: number }

/** An axis covers at least this share of the highest value, so that a change of a few percent also looks small. */
const MIN_SPAN = 0.4
/** Values that come this close to zero, compared to the highest one, get an axis that starts at zero. */
const NEAR_ZERO = 0.25

/** Round ticks in cents or cards. The first and the last one are the ends of the axis. */
export function valueTicks(lowest: number, highest: number): number[] {
  const span = Math.max(highest - lowest, highest * MIN_SPAN, 3)
  const center = (lowest + highest) / 2
  const start = center - span / 2 < highest * NEAR_ZERO ? 0 : center - span / 2
  const end = Math.max(highest, center + span / 2)
  const step = roundStep((end - start) / 3)
  const first = Math.floor(start / step)
  const last = Math.ceil(end / step)
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step)
}

function roundStep(atLeast: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(atLeast, 1)))
  return (([1, 2, 5].find((factor) => factor * power >= atLeast) ?? 10) * power) as number
}

/** Evenly spread days, always with the first and the last one. */
export function dayTicks(first: number, last: number, count: number): number[] {
  const steps = Math.max(1, Math.min(count - 1, last - first))
  return Array.from({ length: steps + 1 }, (_, index) => Math.round(first + ((last - first) * index) / steps))
}

/**
 * Splits a series into the parts that were recorded day by day, the gaps between them, and single days that would be
 * invisible as a line. Days on which the card had no price interrupt both.
 */
export function splitLine(days: number[], points: (ChartPoint | null)[]) {
  const line: string[] = []
  const gaps: string[] = []
  const dots: ChartPoint[] = []
  const at = ({ x, y }: ChartPoint) => `${x.toFixed(1)} ${y.toFixed(1)}`
  const isNextDay = (index: number) => (days[index] ?? 0) - (days[index - 1] ?? 0) === 1

  for (const [index, point] of points.entries()) {
    if (!point) continue
    const previous = points[index - 1]
    const joinsPrevious = previous && isNextDay(index)
    line.push(`${joinsPrevious ? 'L' : 'M'}${at(point)}`)
    if (previous && !joinsPrevious) gaps.push(`M${at(previous)}L${at(point)}`)
    if (!joinsPrevious && !(points[index + 1] && isNextDay(index + 1))) dots.push(point)
  }
  return { line: line.join(''), gaps: gaps.join(''), dots }
}
