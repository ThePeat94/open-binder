type ChartPoint = { x: number; y: number }

export type ChartSeries = {
  label: string
  color: string
  /** One per day, `null` when there was none. */
  values: (number | null)[]
}

type Chart = {
  days: number[]
  series: ChartSeries[]
  /** The ticks for the values are round numbers of `parts`: cents or cards. */
  unit: { parts: number; formatTicks: (ticks: number[]) => string[] }
  width: number
  height: number
}

const MARGIN = { top: 10, right: 8, bottom: 24 }
const CHARACTER_WIDTH = 8
const DAY_LABEL_SPACE = 110

/** Works out where everything in a chart is drawn. The longest label for a value decides where the lines begin. */
export function layoutChart({ days, series, unit, width, height }: Chart) {
  const toParts = (value: number) => Math.round(value * unit.parts)
  const known = series.flatMap(({ values }) => values.filter((value) => value !== null).map(toParts))
  const ticks = valueTicks(Math.min(...known), Math.max(...known))
  const tickLabels = unit.formatTicks(ticks.map((tick) => tick / unit.parts))

  const left = Math.max(...tickLabels.map(({ length }) => length)) * CHARACTER_WIDTH + 8
  const right = width - MARGIN.right
  const top = MARGIN.top
  const bottom = height - MARGIN.bottom

  const [firstDay = 0, lastDay = 1] = [days[0], days.at(-1)]
  const [lowest = 0, highest = 1] = [ticks[0], ticks.at(-1)]
  const toX = (day: number) => left + ((day - firstDay) / (lastDay - firstDay)) * (right - left)
  const toY = (parts: number) => bottom - ((parts - lowest) / (highest - lowest)) * (bottom - top)

  const labelledDays = dayTicks(firstDay, lastDay, Math.max(2, Math.floor((right - left) / DAY_LABEL_SPACE) + 1))
  return {
    left,
    right,
    top,
    bottom,
    dayPositions: days.map(toX),
    valueLabels: ticks.map((tick, index) => ({ label: tickLabels[index], y: toY(tick) })),
    dayLabels: labelledDays.map((day) => ({ day, x: toX(day) })),
    lines: series.map(({ label, color, values }) => {
      const points = days.map((day, index): ChartPoint | null => {
        const value = values[index] ?? null
        return value === null ? null : { x: toX(day), y: toY(toParts(value)) }
      })
      return { label, color, points, ...splitLine(days, points) }
    }),
  }
}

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
