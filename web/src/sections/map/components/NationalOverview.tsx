import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { geoAlbersUsa, geoPath } from 'd3-geo'
import { type AreaFeature, type Areas } from '../../../shared/geography'
import { createRateScale, formatRate, loadStateRates, MISSING_RATE_COLOR, RATE_UNIT, ZERO_RATE_COLOR, type StateRates } from '../lib/stateRates'

const ORIGINAL_VIEW = { scale: 1, x: 0, y: 0 }
const ENTER_STATE_SCALE = 1.75

/** Display projection only: original coordinates and FIPS stay unchanged. */
export function NationalOverview({ areas, onSelect, onZoomSelect }: {
  areas: Areas
  onSelect: (area: AreaFeature) => void
  onZoomSelect: (area: AreaFeature) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const currentView = useRef(ORIGINAL_VIEW)
  const [view, setView] = useState(ORIGINAL_VIEW)
  const zoomTarget = useRef<{ fips?: string; effort: number; entered: boolean }>({ effort: 0, entered: false })
  const pressedAt = useRef<{ x: number; y: number } | undefined>(undefined)
  const [size, setSize] = useState({ width: 800, height: 480 })
  const [hover, setHover] = useState<{ area: AreaFeature; x: number; y: number }>()
  const [data, setData] = useState<StateRates>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const states = useMemo(() => areas.features.filter(f => Number(f.properties.fips) <= 56), [areas])
  const scale = useMemo(() => createRateScale(states.map(area => data?.rates[area.properties.fips] ?? null)), [data, states])
  useEffect(() => {
    const controller = new AbortController()
    loadStateRates(controller.signal).then(next => {
      if (!controller.signal.aborted) setData(next)
    }).catch(() => {
      if (!controller.signal.aborted) setError(true)
    })
    return () => controller.abort()
  }, [attempt])
  useLayoutEffect(() => {
    const element = container.current!
    const resize = () => {
      const { width, height } = element.getBoundingClientRect()
      if (width && height) {
        setSize({ width, height })
        currentView.current = ORIGINAL_VIEW
        zoomTarget.current = { effort: 0, entered: false }
        setView(ORIGINAL_VIEW)
      }
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const element = container.current!
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return
      const current = currentView.current
      if (event.deltaY > 0 && current.scale === 1) return
      event.preventDefault()
      if (zoomTarget.current.entered) return
      const rectangle = element.getBoundingClientRect()
      const x = event.clientX - rectangle.left, y = event.clientY - rectangle.top
      const amount = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rectangle.height : 1)
      const factor = Math.exp(Math.max(-0.32, Math.min(0.32, -amount / 380)))
      const nextScale = Math.max(1, Math.min(2.3, current.scale * factor))
      const ratio = nextScale / current.scale
      const next = nextScale === 1 ? ORIGINAL_VIEW : { scale: nextScale, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio }
      currentView.current = next
      setView(next)
      setHover(undefined)
      if (amount > 0) {
        zoomTarget.current = { effort: 0, entered: false }
        return
      }
      const path = event.target instanceof Element ? event.target.closest('path[data-area-fips]') : null
      const matrix = path instanceof SVGPathElement ? path.getScreenCTM()?.inverse() : undefined
      const inside = path instanceof SVGPathElement && matrix && [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([dx, dy]) =>
        path.isPointInFill(new DOMPoint(event.clientX + dx, event.clientY + dy).matrixTransform(matrix)))
      const fips = inside ? path.getAttribute('data-area-fips') ?? undefined : undefined
      const effort = fips ? (zoomTarget.current.fips === fips ? zoomTarget.current.effort : 0) + Math.log(factor) : 0
      zoomTarget.current = { fips, effort, entered: false }
      if (fips && effort >= 0.54 && nextScale >= ENTER_STATE_SCALE) {
        const state = states.find(area => area.properties.fips === fips)
        if (state) {
          zoomTarget.current.entered = true
          onZoomSelect(state)
        }
      }
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [states, onZoomSelect])
  const path = useMemo(() => geoPath(geoAlbersUsa().fitExtent(
    [[12, 12], [Math.max(30, size.width - 12), Math.max(40, size.height - 26)]],
    { type: 'FeatureCollection', features: states },
  )), [states, size])
  const preview = (area: AreaFeature, x: number, y: number) => setHover({ area, x, y })
  useLayoutEffect(() => {
    if (!hover || !tooltip.current) return
    const { offsetWidth, offsetHeight } = tooltip.current
    const x = Math.max(8, Math.min(size.width - offsetWidth - 8, hover.x + 10))
    const above = hover.y - offsetHeight - 8
    const y = above >= 8 ? above : hover.y + 8
    tooltip.current.style.transform = `translate(${x}px, ${y}px)`
  }, [hover, size.width, data])
  const rateLabel = (area: AreaFeature) => {
    const rate = data?.rates[area.properties.fips] ?? null
    if (!data) return error ? 'State rates unavailable' : 'Loading state rates'
    return rate === null ? `No rate data · ${data.year}` : `${formatRate(rate)} ${RATE_UNIT} · ${data.year}`
  }
  return <>
    <div ref={container} className="city-map national-overview" role="region" aria-label="United States overview with Alaska and Hawaii insets">
      <svg viewBox={`0 0 ${size.width} ${size.height}`} aria-label="Select a U.S. state" onMouseLeave={() => setHover(undefined)}
        onPointerDown={event => { pressedAt.current = { x: event.clientX, y: event.clientY } }}>
        <g transform={`translate(${view.x},${view.y}) scale(${view.scale})`}>
        {states.map(area => <path key={area.properties.fips} d={path(area) ?? ''}
          data-area-fips={area.properties.fips} data-level="state" data-rate={data ? data.rates[area.properties.fips] ?? 'missing' : undefined}
          data-inset={['02', '15'].includes(area.properties.fips) ? area.properties.state_abb : undefined}
          fill={scale.color(data?.rates[area.properties.fips] ?? null)} stroke="var(--map-boundary)" strokeWidth={0.8}
          vectorEffect="non-scaling-stroke" role="button" tabIndex={0}
          aria-label={`${area.properties.name} · ${rateLabel(area)}`}
          onClick={event => {
            const start = pressedAt.current
            if (event.detail === 0 || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) onSelect(area)
          }}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(area) }
          }}
          onMouseMove={event => {
            const rect = container.current!.getBoundingClientRect()
            preview(area, event.clientX - rect.left, event.clientY - rect.top)
          }}
          onMouseLeave={() => setHover(undefined)}
          onFocus={event => {
            const rect = event.currentTarget.getBoundingClientRect(), parent = container.current!.getBoundingClientRect()
            preview(area, rect.x - parent.x, rect.y - parent.y)
          }} onBlur={() => setHover(undefined)} />)}
        {states.filter(f => ['02', '15'].includes(f.properties.fips)).map(area => {
          const bounds = path.bounds(area)
          return <text key={area.properties.fips} x={(bounds[0][0] + bounds[1][0]) / 2} y={bounds[1][1] + 15}
            className="inset-label" textAnchor="middle">{area.properties.name}</text>
        })}
        </g>
      </svg>
      {hover && <div ref={tooltip} className="national-tooltip popover-surface" role="tooltip">
        {hover.area.properties.name} · {rateLabel(hover.area)}
      </div>}
    </div>
    <div className="choropleth-legend" aria-label="State rate legend">
      <strong>State femicide rates{data && ` · ${data.year}`}</strong>
      <span>Female homicide victims per 100,000 women</span>
      {data ? <>
        {scale.max > 0 && <>
          <div className="color-ramp" style={{ background: scale.ramp }} />
          <div className="legend-values"><span>{formatRate(scale.min)}</span><span>{formatRate(scale.max)}</span></div>
        </>}
        <div className="legend-keys">
          <span><i style={{ background: ZERO_RATE_COLOR }} />0 reported</span>
          <span><i style={{ background: MISSING_RATE_COLOR }} />No data</span>
        </div>
      </> : error
        ? <div role="alert">State rates could not be loaded. <button onClick={() => {
          setError(false)
          setAttempt(value => value + 1)
        }}>Retry rates</button></div>
        : <span role="status">Loading state rates…</span>}
    </div>
  </>
}
