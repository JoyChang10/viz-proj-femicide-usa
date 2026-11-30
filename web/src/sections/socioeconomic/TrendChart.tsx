import { useState } from 'react'
import { REPORTING_GAP, type Metric, type TrendPoint } from './trendsData'

const WIDTH = 420
const HEIGHT = 164
const LEFT = 39
const RIGHT = WIDTH - 13
const TOP = 10
const BOTTOM = HEIGHT - 26

function line(geometry: TrendPoint[], key: 'state' | 'national', x: (year: number) => number, y: (rate: number) => number) {
  let drawing = false
  return geometry.map(point => {
    const rate = point[key]
    if (rate === null) { drawing = false; return '' }
    const next = `${drawing ? 'L' : 'M'}${x(point.year)},${y(rate)}`
    drawing = true
    return next
  }).join(' ')
}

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

export function TrendChart({ metric, points, state }: { metric: Metric; points: TrendPoint[]; state: string }) {
  const [highlight, setHighlight] = useState<number>()
  const latest = points.filter(point => point.state !== null && point.national !== null).at(-1)
  const percentage = metric.unit === '%'
  const format = (value: number | null) => value === null ? 'No data' : `${value.toFixed(metric.decimals)}${percentage ? '%' : ''}`
  const formatDiff = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(metric.decimals)}${percentage ? ' pts' : ''}`
  const delta = latest ? latest.state! - latest.national! : 0
  const values = points.flatMap(({ state, national }) => [state, national].filter((value): value is number => value !== null))
  const first = points[0].year, last = points[points.length - 1].year
  const min = Math.min(...values), max = Math.max(...values)
  const extent = Math.max(max - min, 0.1)
  const yMin = Math.max(0, min - extent * 0.13), yMax = max + extent * 0.13
  const x = (year: number) => LEFT + (year - first + 0.5) / (last - first + 1) * (RIGHT - LEFT)
  const y = (value: number) => BOTTOM - (value - yMin) / (yMax - yMin) * (BOTTOM - TOP)
  const selected = highlight === undefined ? undefined : points[highlight]
  const gap = metric.unit !== '%'
  const ticks = points.filter(point => point.year % 5 === 0 || point.year === last)

  return <figure className="trend-chart" aria-label={metric.title} data-metric={metric.key}>
    <figcaption>
      <h3>{metric.title} <span className="trend-unit">{metric.unit}</span></h3>
      {latest ? <p className="trend-summary" data-year={latest.year} data-state-value={latest.state} data-national-value={latest.national}>
        {latest.year} · <strong>{format(latest.state)}</strong> vs US {format(latest.national)}
        {' '}<span className={delta === 0 ? undefined : (delta > 0) === metric.higherIsWorse ? 'trend-worse' : 'trend-better'}>
          ({formatDiff(delta)})
        </span>
      </p> : <p className="trend-summary">No comparable state data.</p>}
    </figcaption>
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} tabIndex={0} role="img"
      aria-label={`${metric.title} in ${state} and the US, ${first} to ${last}. Use arrow keys to read years.`}
      onPointerMove={event => {
        const rectangle = event.currentTarget.getBoundingClientRect()
        const px = (event.clientX - rectangle.left) / rectangle.width * WIDTH
        setHighlight(Math.max(0, Math.min(points.length - 1, Math.round((px - LEFT) / (RIGHT - LEFT) * points.length - 0.5))))
      }}
      onPointerLeave={() => setHighlight(undefined)} onBlur={() => setHighlight(undefined)}
      onKeyDown={event => {
        const current = highlight ?? points.length - 1
        const indices = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: points.length - 1 }
        if (!(event.key in indices)) return
        event.preventDefault()
        setHighlight(Math.max(0, Math.min(points.length - 1, indices[event.key as keyof typeof indices])))
      }}>
      {gap && <rect className="trend-gap" x={x(REPORTING_GAP[0])} y={TOP} width={x(REPORTING_GAP[1]) - x(REPORTING_GAP[0])} height={BOTTOM - TOP} />}
      {values.length > 0 && [0, 1, 2, 3].map(tick => {
        const value = yMin + tick * (yMax - yMin) / 3
        return <g key={tick} className="trend-grid">
          <line x1={LEFT} x2={RIGHT} y1={y(value)} y2={y(value)} />
          <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">{format(value)}</text>
        </g>
      })}
      {comparisonShading(points, metric.higherIsWorse).map((polygon, index) =>
        <polygon key={index} className={polygon.worse ? 'trend-worse-area' : 'trend-better-area'}
          points={polygon.points.map(([year, value]) => `${x(year)},${y(value)}`).join(' ')} />)}
      <path className="trend-us-line" d={line(points, 'national', x, y)} />
      <path className="trend-state-line" d={line(points, 'state', x, y)} />
      {points.map(point => point.state === null ? null :
        <circle key={point.year} className="trend-dot" cx={x(point.year)} cy={y(point.state)} r={2.1} />)}
      {ticks.map(point => <text className="trend-tick" key={point.year} x={x(point.year)} y={BOTTOM + 17} textAnchor="middle">{point.year}</text>)}
      {selected && <line className="trend-guide" x1={x(selected.year)} x2={x(selected.year)} y1={TOP} y2={BOTTOM} />}
    </svg>
    <p className="trend-readout" role="status">{selected && <>
      <strong>{selected.year}</strong> · {state} {format(selected.state)} · US {format(selected.national)}
      {selected.state !== null && selected.national !== null && ` · Difference ${formatDiff(selected.state - selected.national)}`}
    </>}</p>
  </figure>
}
