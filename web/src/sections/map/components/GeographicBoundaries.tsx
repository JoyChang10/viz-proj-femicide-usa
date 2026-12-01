import { useEffect } from 'react'
import L from 'leaflet'
import { useMap } from 'react-leaflet'
import type { AreaFeature, Areas } from '../../../shared/geography'
import { number } from '../../../shared/format'

const BUBBLE_DIAMETER = 32
const BUBBLE_GAP = 3

function tooltip(lines: string[]) {
  const element = document.createElement('div')
  for (const [index, line] of lines.entries()) {
    const row = document.createElement(index === 0 && lines.length > 1 ? 'strong' : 'div')
    if (index > 0) {
      row.className = 'county-tooltip-row'
      const symbol = document.createElement('span')
      symbol.className = index === 2 ? 'geo-symbol profile-symbol'
        : `geo-symbol county-symbol${line === 'No reported data' ? ' missing-symbol' : ''}`
      symbol.setAttribute('aria-hidden', 'true')
      if (line === 'No reported data') symbol.textContent = '—'
      row.append(symbol)
    }
    row.append(line)
    element.append(row)
  }
  return element
}

export function GeographicBoundaries({ areas, level, stateOverview, selectedCounty, countyProfiles, onSelect }: {
  areas: Areas
  level: 'state' | 'county'
  stateOverview: boolean
  selectedCounty?: string
  countyProfiles: ReadonlyMap<string, { count: number }>
  onSelect: (area: AreaFeature) => void
}) {
  const map = useMap()

  useEffect(() => {
    const anchors: { area: AreaFeature; boundary: L.Polygon; lines: string[]; label: string }[] = []
    const layer = L.geoJSON(areas, {
      style: feature => {
        const selected = feature?.properties.fips === selectedCounty
        return {
          color: selected ? 'var(--selected-gold)' : 'var(--map-boundary)',
          weight: selected ? 3.5 : 0.85,
          fillColor: selected ? 'var(--gold)' : 'var(--map-land)',
          fillOpacity: selected ? 0.13 : stateOverview ? 0.82 : 0.24,
        }
      },
      onEachFeature: (feature, areaLayer) => {
        const area = feature as AreaFeature
        const { fips, name, state_abb, count } = area.properties
        const profiles = countyProfiles.get(fips)?.count ?? 0
        const reported = count === null ? 'No reported data' : `${number(count)} reported ${count === 1 ? 'victim' : 'victims'}`
        const lines = level === 'county'
          ? [`${name}, ${state_abb}`, reported, `${number(profiles)} available victim ${profiles === 1 ? 'profile' : 'profiles'}`]
          : [`${name} · ${reported}`]
        const label = lines.join(' · ')
        const activate = () => onSelect(area)
        const boundary = areaLayer as L.Polygon
        anchors.push({ area, boundary, lines, label })
        boundary.bindTooltip(tooltip(lines), { sticky: true }).on({
          click: activate,
          mouseover: () => { if (fips !== selectedCounty) boundary.setStyle({ color: 'var(--selected-gold)', weight: 2 }) },
          mouseout: () => layer.resetStyle(boundary),
        })
        boundary.on('add', () => {
          const element = boundary.getElement()
          if (!element) return
          element.setAttribute('data-area-fips', fips)
          element.setAttribute('data-count', count === null ? 'missing' : String(count))
          element.setAttribute('data-level', level)
          element.setAttribute('data-selected', String(fips === selectedCounty))
          element.setAttribute('aria-label', label)
          element.setAttribute('role', 'button')
          element.setAttribute('tabindex', '0')
          const onKeyDown = (event: Event) => {
            if (['Enter', ' '].includes((event as KeyboardEvent).key)) {
              event.preventDefault()
              event.stopPropagation()
              activate()
            }
          }
          const open = () => boundary.openTooltip(boundary.getCenter())
          const close = () => boundary.closeTooltip()
          element.addEventListener('keydown', onKeyDown)
          element.addEventListener('focus', open)
          element.addEventListener('blur', close)
          boundary.once('remove', () => {
            element.removeEventListener('keydown', onKeyDown)
            element.removeEventListener('focus', open)
            element.removeEventListener('blur', close)
          })
        })
      },
    }).addTo(map)

    if (level !== 'county') return () => { layer.remove() }

    const pane = map.getPane('county-counts') ?? map.createPane('county-counts')
    pane.style.zIndex = '590'
    const bubbles = L.layerGroup().addTo(map)
    const markers = new Map<string, L.Marker>()
    const candidates = anchors.filter(({ area }) => area.properties.fips !== selectedCounty)
      .sort((a, b) => (b.area.properties.count ?? -1) - (a.area.properties.count ?? -1)
      || a.area.properties.fips.localeCompare(b.area.properties.fips))
      .map(({ area, boundary, lines, label }) => ({ area, lines, label, center: boundary.getCenter() }))
    const radius = BUBBLE_DIAMETER / 2
    let frame: number | undefined

    const update = () => {
      const size = map.getSize()
      const occupied: L.Point[] = []
      const visible = new Set<string>()
      for (const { area, center, lines, label } of candidates) {
        const point = map.latLngToContainerPoint(center)
        if (point.x < radius || point.y < radius || point.x > size.x - radius || point.y > size.y - radius) continue
        if (occupied.some(other => point.distanceTo(other) < BUBBLE_DIAMETER + BUBBLE_GAP)) continue
        occupied.push(point)
        const { fips, count } = area.properties
        visible.add(fips)
        if (markers.has(fips)) continue

        const text = document.createElement('span')
        text.textContent = count === null ? '—' : number(count)
        const marker = L.marker(center, {
          icon: L.divIcon({ className: `county-count-marker geo-symbol county-symbol${count === null ? ' missing-symbol' : ''}`,
            html: text, iconSize: [BUBBLE_DIAMETER, BUBBLE_DIAMETER] }),
          pane: 'county-counts',
          autoPanOnFocus: false,
          riseOnHover: true,
        }).bindTooltip(tooltip(lines)).on('click', () => onSelect(area)).addTo(bubbles)
        const element = marker.getElement()
        if (element) {
          element.dataset.countyFips = fips
          element.dataset.count = count === null ? 'missing' : String(count)
          element.setAttribute('aria-label', label)
          const onKeyDown = (event: KeyboardEvent) => {
            if (['Enter', ' '].includes(event.key) && !event.repeat) {
              event.preventDefault()
              event.stopPropagation()
              marker.fire('click')
            }
          }
          element.addEventListener('keydown', onKeyDown)
          marker.once('remove', () => element.removeEventListener('keydown', onKeyDown))
        }
        markers.set(fips, marker)
      }
      for (const [fips, marker] of markers) {
        if (!visible.has(fips)) {
          if (marker.getElement() === document.activeElement) map.getContainer().focus({ preventScroll: true })
          bubbles.removeLayer(marker)
          markers.delete(fips)
        }
      }
    }

    const scheduleUpdate = () => {
      if (frame === undefined) frame = requestAnimationFrame(() => {
        frame = undefined
        update()
      })
    }
    scheduleUpdate()
    map.on('moveend zoomend resize', scheduleUpdate)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      map.off('moveend zoomend resize', scheduleUpdate)
      bubbles.remove()
      layer.remove()
    }
  }, [map, areas, level, stateOverview, selectedCounty, countyProfiles, onSelect])

  return null
}
