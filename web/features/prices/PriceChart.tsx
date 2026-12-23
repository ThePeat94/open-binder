import { Text } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { type KeyboardEvent, type PointerEvent, useState } from 'react'
import { formatPrice } from '../../format.ts'
import { type ChartPoint, dayTicks, splitLine, valueTicks } from './chartScale.ts'
import classes from './PriceChart.module.css'

const DAY = 24 * 60 * 60 * 1000
const MARGIN = { top: 10, right: 8, bottom: 24 }
const CHARACTER_WIDTH = 7.3
const DAY_LABEL_SPACE = 110

const format = (options: Intl.DateTimeFormatOptions) => {
  const { format } = new Intl.DateTimeFormat('de-DE', { ...options, timeZone: 'UTC' })
  return (day: number) => format(day * DAY)
}
const formatFullDate = format({ day: 'numeric', month: 'short', year: 'numeric' })
const formatDay = format({ day: 'numeric', month: 'short' })
const formatMonth = format({ month: 'short', year: '2-digit' })
const wholeEuros = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

export type ChartSeries = {
  label: string
  color: string
  /** One price in euros per day, `null` when there was none. */
  prices: (number | null)[]
}

type Props = {
  /** Says what the chart shows, for screen readers. */
  label: string
  /** ISO dates in ascending order. Missing dates are drawn as gaps. */
  days: string[]
  series: ChartSeries[]
  height?: number
}

export function PriceChart({ label, days, series, height = 200 }: Props) {
  const { ref, width } = useElementSize()
  const dayNumbers = days.map((date) => Date.parse(date) / DAY)
  const hasGaps = dayNumbers.some((day, index) => index > 0 && day - (dayNumbers[index - 1] ?? 0) > 1)

  return (
    <div ref={ref} className={classes.chart}>
      {days.length < 2 ? (
        <Empty day={dayNumbers[0]} height={height} />
      ) : (
        <>
          {(series.length > 1 || hasGaps) && (
            <ul className={classes.legend}>
              {series.length > 1 &&
                series.map(({ label, color }) => (
                  <li key={label}>
                    <span className={classes.key} style={{ background: color }} />
                    {label}
                  </li>
                ))}
              {hasGaps && (
                <li>
                  <span className={classes.gapKey} />
                  Tage ohne Daten
                </li>
              )}
            </ul>
          )}
          <div style={{ height }}>
            {width > 0 && <Plot label={label} days={dayNumbers} series={series} width={width} height={height} />}
          </div>
        </>
      )}
    </div>
  )
}

function Empty({ day, height }: { day: number | undefined; height: number }) {
  const today = Math.floor(Date.now() / DAY)
  return (
    <div className={classes.empty} style={{ minHeight: height }}>
      <Text fw={600}>
        {day === undefined
          ? 'Noch keine Preise vorhanden'
          : `Preisverlauf beginnt ${day === today ? 'heute' : `am ${formatFullDate(day)}`}`}
      </Text>
      {day !== undefined && (
        <Text size="sm" c="dimmed">
          Die Kurve erscheint, sobald ein zweiter Tag dazukommt.
        </Text>
      )}
    </div>
  )
}

type PlotProps = { label: string; days: number[]; series: ChartSeries[]; width: number; height: number }

function Plot({ label, days, series, width, height }: PlotProps) {
  const [active, setActive] = useState<number | null>(null)
  const last = days.length - 1

  const cents = series.map(({ prices }) => prices.map((price) => (price === null ? null : Math.round(price * 100))))
  const known = cents.flat().filter((value) => value !== null)
  const ticks = valueTicks(Math.min(...known), Math.max(...known))
  const [bottomTick = 0, topTick = 1] = [ticks[0], ticks.at(-1)]
  const formatTick = (tick: number) =>
    ticks.every((value) => value % 100 === 0) ? wholeEuros.format(tick / 100) : formatPrice(tick / 100)

  const left = Math.max(...ticks.map((tick) => formatTick(tick).length)) * CHARACTER_WIDTH + 8
  const right = width - MARGIN.right
  const bottom = height - MARGIN.bottom
  const [firstDay = 0, lastDay = 1] = [days[0], days[last]]
  const toX = (day: number) => left + ((day - firstDay) / (lastDay - firstDay)) * (right - left)
  const toY = (value: number) => bottom - ((value - bottomTick) / (topTick - bottomTick)) * (bottom - MARGIN.top)

  const lines = series.map(({ label, color }, index) => {
    const points = days.map((day, position): ChartPoint | null => {
      const value = cents[index]?.[position] ?? null
      return value === null ? null : { x: toX(day), y: toY(value) }
    })
    return { label, color, points, ...splitLine(days, points) }
  })

  const labelledDays = dayTicks(firstDay, lastDay, Math.max(2, Math.floor((right - left) / DAY_LABEL_SPACE) + 1))
  const formatDayTick = lastDay - firstDay > 300 ? formatMonth : formatDay

  const activeX = active === null ? 0 : toX(days[active] ?? firstDay)
  const readout = (index: number) =>
    series.map(({ label, color, prices }) => {
      const price = prices[index] ?? null
      return { label, color, price: price === null ? 'kein Preis' : formatPrice(price) }
    })

  function activateNearest(event: PointerEvent) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    const distance = (index: number) => Math.abs(toX(days[index] ?? firstDay) - x)
    setActive(days.reduce((best, _, index) => (distance(index) < distance(best) ? index : best), 0))
  }

  function onKeyDown(event: KeyboardEvent) {
    const current = active ?? last
    const target = {
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      PageDown: current - 7,
      PageUp: current + 7,
      Home: 0,
      End: last,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    setActive(Math.max(0, Math.min(last, target)))
  }

  return (
    <div
      className={classes.plot}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={active ?? last}
      aria-valuetext={[
        formatFullDate(days[active ?? last] ?? lastDay),
        ...readout(active ?? last).map(({ label, price }) => `${label} ${price}`),
      ].join(', ')}
      onFocus={() => setActive((index) => index ?? last)}
      onBlur={() => setActive(null)}
      onKeyDown={onKeyDown}
      onPointerDown={activateNearest}
      onPointerMove={activateNearest}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setActive(null)
      }}
    >
      <svg width={width} height={height} aria-hidden="true">
        {ticks.map((tick) => (
          <g key={tick}>
            <line className={classes.grid} x1={left} x2={right} y1={toY(tick)} y2={toY(tick)} />
            <text className={classes.tick} x={left - 8} y={toY(tick)} dy="0.35em" textAnchor="end">
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {labelledDays.map((day, index) => (
          <text
            key={day}
            className={classes.tick}
            x={toX(day)}
            y={height - 6}
            textAnchor={index === 0 ? 'start' : index === labelledDays.length - 1 ? 'end' : 'middle'}
          >
            {formatDayTick(day)}
          </text>
        ))}
        {active !== null && (
          <line className={classes.crosshair} x1={activeX} x2={activeX} y1={MARGIN.top} y2={bottom} />
        )}
        {lines.map(({ label, color, points, line, gaps, dots }) => {
          const marked = active === null ? points.findLast((point) => point !== null) : points[active]
          return (
            <g key={label} style={{ color }}>
              <path className={classes.gap} d={gaps} />
              <path className={classes.line} d={line} />
              {dots.map(({ x, y }) => (
                <circle key={x} className={classes.dot} cx={x} cy={y} r={2.5} />
              ))}
              {marked && <circle className={classes.marker} cx={marked.x} cy={marked.y} r={5} />}
            </g>
          )
        })}
      </svg>
      {active !== null && (
        <div
          className={classes.tooltip}
          style={activeX > (left + right) / 2 ? { right: width - activeX + 14 } : { left: activeX + 14 }}
        >
          <div className={classes.date}>{formatFullDate(days[active] ?? firstDay)}</div>
          {readout(active).map(({ label, color, price }) => (
            <div key={label} className={classes.row}>
              <span className={classes.key} style={{ background: color }} />
              <strong className="mono">{price}</strong>
              {series.length > 1 && <span className={classes.name}>{label}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
