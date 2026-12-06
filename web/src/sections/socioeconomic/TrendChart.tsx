import { useLayoutEffect, useRef, useState } from 'react'
import { REPORTING_GAP, type Metric, type Series, type TrendPoint } from './trendsData'

// Chart size: the width follows the panel; the height comes from --trend-chart-height in trends.css.
// Everything below is in real pixels, so changing the height never stretches text or dots.
const LEFT = 39          // room for the y-axis labels
const RIGHT_PAD = 13
const TOP = 10
const BOTTOM_PAD = 26    // room for the year labels
const CALLOUT_GAP = 15   // minimum vertical distance between two callouts, in pixels

/** A line drawn on top of the US average: the state, or the selected county (most local last). */
export type ChartLine = { kind: 'state' | 'county'; label: string; values: Series }

function path(years: number[], values: Series, x: (year: number) => number, y: (rate: number) => number) {
  let drawing = false
  return years.map((year, index) => {
    const rate = values[index]
    if (rate === null) { drawing = false; return '' }
    const next = `${drawing ? 'L' : 'M'}${x(year)},${y(rate)}`
    drawing = true
    return next
  }).join(' ')
}

/** Polygons between the compared line (`state`) and the US line (`national`), split where the
 *  lines cross. Segments with a missing value on either side are left unshaded. */
export function comparisonShading(points: TrendPoint[], higherIsWorse: boolean) {
  const polygons: { worse: boolean; points: [number, number][] }[] = []
  const add = (delta: number, vertices: [number, number][]) =>
    polygons.push({ worse: (delta > 0) === higherIsWorse, points: vertices })
  for (let index = 1; index < points.length; index++) {
    const { year: start, state: a, national: c } = points[index - 1]
    const { year: end, state: b, national: d } = points[index]
    if (a === null || b === null || c === null || d === null) continue
    const first = a - c, last = b - d
    if (first === 0 && last === 0) continue
    if (first * last >= 0) {
      add(first || last, [[start, a], [end, b], [end, d], [start, c]])
    } else {
      const fraction = first / (first - last)
      const cross: [number, number] = [start + fraction * (end - start), a + fraction * (b - a)]
      add(first, [[start, a], cross, [start, c]])
      add(last, [cross, [end, b], [end, d]])
    }
  }
  return polygons
}

interface TrendChartProps {
  metric: Metric
  years: number[]
  /** US average for each year, or null in the national view (where the US is the only line). */
  us: Series | null
  lines: ChartLine[]
  /** The line shaded against the US (county when it has data, otherwise state). */
  focus: Series | null
  /** Hovered year (index into `years`), shared by every chart in the section. */
  highlight?: number
  onHighlight: (index?: number) => void
  place: string
}

/** The plot area's size in pixels, kept up to date as the panel resizes. */
function usePlotSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 420, height: 120 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      if (width > 0 && height > 0) setSize(old => old.width === width && old.height === height ? old : { width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

export function TrendChart({ metric, years, us, lines, focus, highlight, onHighlight, place }: TrendChartProps) {
  const [focused, setFocused] = useState(false)
  const [plotRef, { width: WIDTH, height: HEIGHT }] = usePlotSize()
  const RIGHT = WIDTH - RIGHT_PAD
  const BOTTOM = HEIGHT - BOTTOM_PAD
  const percentage = metric.unit === '%'
  const format = (value: number | null) => value === null ? 'No data' : `${value.toFixed(metric.decimals)}${percentage ? '%' : ''}`
  const formatDiff = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(metric.decimals)}${percentage ? ' pts' : ''}`

  const values = [...(us ?? []), ...lines.flatMap(line => line.values)].filter((value): value is number => value !== null)
  const first = years[0], last = years[years.length - 1]
  const min = values.length ? Math.min(...values) : 0, max = values.length ? Math.max(...values) : 1
  const extent = Math.max(max - min, 0.1)
  const yMin = Math.max(0, min - extent * 0.13), yMax = max + extent * 0.13
  const x = (year: number) => LEFT + (year - first + 0.5) / (last - first + 1) * (RIGHT - LEFT)
  const y = (value: number) => BOTTOM - (value - yMin) / (yMax - yMin) * (BOTTOM - TOP)
  const ticks = years.filter(year => year % 5 === 0 || year === last)
  const showGap = metric.key === 'female_victims_per_100k_women'
  const shading = us && focus
    ? comparisonShading(years.map((year, index) => ({ year, state: focus[index], national: us[index] })), metric.higherIsWorse)
    : []

  // Callouts for the hovered year: one per line that has a value (none for the US line)
  const selectedYear = highlight === undefined ? undefined : years[highlight]
  const usAtYear = highlight === undefined || !us ? null : us[highlight]
  const callouts = highlight === undefined ? [] : lines.flatMap(line => {
    const value = line.values[highlight]
    if (value === null) return []
    const diff = usAtYear === null ? '' : ` (${formatDiff(value - usAtYear)} vs US)`
    return [{ kind: line.kind, text: `${line.label}: ${format(value)}${diff}`, y: y(value) }]
  }).sort((a, b) => a.y - b.y)
  for (let index = 1; index < callouts.length; index++) {   // keep callouts from overlapping
    callouts[index].y = Math.max(callouts[index].y, callouts[index - 1].y + CALLOUT_GAP)
  }
  for (const callout of callouts) callout.y = Math.min(callout.y, HEIGHT - 8)   // stay inside the plot
  const flip = selectedYear !== undefined && x(selectedYear) > WIDTH * 0.55

  // Screen-reader summary of the hovered year (only the focused chart announces it)
  const readout = selectedYear === undefined ? '' : [
    String(selectedYear),
    ...lines.map(line => `${line.label} ${format(line.values[highlight!])}`),
    ...(us ? [`US ${format(usAtYear)}`] : []),
  ].join(' · ') + (focus && us && focus[highlight!] !== null && usAtYear !== null
    ? ` · Difference ${formatDiff(focus[highlight!]! - usAtYear)}` : '')

  const pick = (clientX: number, element: Element) => {
    const rectangle = element.getBoundingClientRect()
    const px = (clientX - rectangle.left) / rectangle.width * WIDTH
    onHighlight(Math.max(0, Math.min(years.length - 1, Math.round((px - LEFT) / (RIGHT - LEFT) * years.length - 0.5))))
  }

  return <figure className="trend-chart" aria-label={metric.title} data-metric={metric.key}>
    <figcaption>
      <h3>{metric.title} <span className="trend-unit">{metric.unit}</span></h3>
    </figcaption>
    <div className="trend-plot" ref={plotRef}>
      <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} tabIndex={0} role="img"
        aria-label={`${metric.title} in ${place}, ${first} to ${last}. Use arrow keys to read years.`}
        onPointerMove={event => pick(event.clientX, event.currentTarget)}
        onPointerLeave={() => onHighlight(undefined)}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); onHighlight(undefined) }}
        onKeyDown={event => {
          const current = highlight ?? years.length - 1
          const indices = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: years.length - 1 }
          if (!(event.key in indices)) return
          event.preventDefault()
          onHighlight(Math.max(0, Math.min(years.length - 1, indices[event.key as keyof typeof indices])))
        }}>
        {showGap && <rect className="trend-gap" x={x(REPORTING_GAP[0])} y={TOP} width={x(REPORTING_GAP[1]) - x(REPORTING_GAP[0])} height={BOTTOM - TOP} />}
        {values.length > 0 && [0, 1, 2, 3].map(tick => {
          const value = yMin + tick * (yMax - yMin) / 3
          return <g key={tick} className="trend-grid">
            <line x1={LEFT} x2={RIGHT} y1={y(value)} y2={y(value)} />
            <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">{format(value)}</text>
          </g>
        })}
        {shading.map((polygon, index) =>
          <polygon key={index} className={polygon.worse ? 'trend-worse-area' : 'trend-better-area'}
            points={polygon.points.map(([year, value]) => `${x(year)},${y(value)}`).join(' ')} />)}
        {us && <path className="trend-us-line" d={path(years, us, x, y)} />}
        {lines.map(line => <g key={line.kind}>
          <path className={`trend-${line.kind}-line`} d={path(years, line.values, x, y)} />
          {years.map((year, index) => line.values[index] === null ? null :
            <circle key={year} className={`trend-dot trend-dot--${line.kind}`} cx={x(year)} cy={y(line.values[index]!)} r={2.1} />)}
        </g>)}
        {ticks.map(year => <text className="trend-tick" key={year} x={x(year)} y={BOTTOM + 17} textAnchor="middle">{year}</text>)}
        {selectedYear !== undefined && <line className="trend-guide" x1={x(selectedYear)} x2={x(selectedYear)} y1={TOP} y2={BOTTOM} />}
      </svg>
      {selectedYear !== undefined && callouts.map(callout =>
        <span key={callout.kind} className={`trend-callout trend-callout--${callout.kind}${flip ? ' trend-callout--left' : ''}`}
          style={{ left: x(selectedYear), top: callout.y }} aria-hidden="true">
          {callout.text}
        </span>)}
    </div>
    <p className="sr-only" role="status" aria-live={focused ? 'polite' : 'off'}>{readout}</p>
  </figure>
}
