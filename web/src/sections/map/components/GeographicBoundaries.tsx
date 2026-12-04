import { useEffect } from 'react'
import L from 'leaflet'
import { useMap } from 'react-leaflet'
import type { AreaFeature, Areas } from '../../../shared/geography'
import { number } from '../../../shared/format'

const BUBBLE_DIAMETER = 32
const BUBBLE_GAP = 3
const TOOLTIP_GAP = 7
const TOOLTIP_INSET = 4

function tooltip(lines: string[], exploreProfiles: boolean) {
  const element = document.createElement('div')
  for (const [index, line] of lines.entries()) {
    const row = document.createElement(index === 0 && lines.length > 1 ? 'strong' : 'div')
    if (index > 0) {
      row.className = 'county-tooltip-row'
      const symbol = document.createElement('span')
      symbol.className = index === 2 ? 'geo-symbol profile-count-symbol'
        : `geo-symbol county-symbol${line === 'No reported data' ? ' missing-symbol' : ''}`
      symbol.setAttribute('aria-hidden', 'true')
      if (line === 'No reported data') symbol.textContent = '—'
      row.append(symbol)
    }
    row.append(line)
    element.append(row)
  }
  if (exploreProfiles) {
    const note = document.createElement('div')
    note.className = 'county-tooltip-note'
    note.textContent = 'Click to explore this county.'
    element.append(note)
  }
  return element
}

function bubbleSize(count: number | null, profiles: number): [number, number] {
  if (!profiles) return [BUBBLE_DIAMETER, BUBBLE_DIAMETER]
  const digits = Math.max(number(count ?? 0).length, number(profiles).length)
  const diameter = BUBBLE_DIAMETER + Math.max(0, digits - 3) * 6
  return [diameter, diameter]
}

function placeCountyTooltip(map: L.Map, tip: L.Tooltip, location: L.LatLng, [width, height]: [number, number]) {
  const element = tip.getElement()
  if (!element) return
  const { x, y } = map.latLngToContainerPoint(location)
  const size = map.getSize()
  const halfWidth = element.offsetWidth / 2
  const halfHeight = element.offsetHeight / 2
  const left = halfWidth + TOOLTIP_INSET
  const top = halfHeight + TOOLTIP_INSET
  const above = y - height / 2 - TOOLTIP_GAP - halfHeight
  const below = y + height / 2 + TOOLTIP_GAP + halfHeight
  const centerX = Math.min(Math.max(x, left), size.x - left)
  if (above >= top || below <= size.y - top) {
    tip.setLatLng(map.containerPointToLatLng([centerX, above >= top ? above : below]))
    return
  }
  const west = x - width / 2 - TOOLTIP_GAP - halfWidth
  const east = x + width / 2 + TOOLTIP_GAP + halfWidth
  const side = west >= left ? west : east <= size.x - left ? east : undefined
  if (side !== undefined) {
    tip.setLatLng(map.containerPointToLatLng([side, Math.min(Math.max(y, top), size.y - top)]))
    return
  }
  tip.setLatLng(map.containerPointToLatLng([centerX, y >= size.y / 2 ? above : below]))
}

function markerIcon(count: number | null, profiles: number, iconSize: [number, number]) {
  const reported = count === null ? '—' : number(count)
  const text = document.createElement('span')
  text.textContent = reported
  if (!profiles) {
    return L.divIcon({ className: `county-count-marker geo-symbol county-symbol${count === null ? ' missing-symbol' : ''}`,
      html: text, iconSize })
  }
  const pair = document.createElement('span')
  pair.className = 'county-pair'
  pair.setAttribute('aria-hidden', 'true')
  text.className = `county-half county-half--reported${count === null ? ' missing-symbol' : ''}`
  const profileText = document.createElement('span')
  profileText.className = 'county-half county-half--profiles'
  profileText.textContent = number(profiles)
  pair.append(text, profileText)
  return L.divIcon({ className: 'county-count-marker county-count-marker--split', html: pair, iconSize })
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
        boundary.bindTooltip(tooltip(lines, stateOverview && profiles > 0), { sticky: true }).on({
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
      .map(anchor => ({ ...anchor, profiles: stateOverview ? countyProfiles.get(anchor.area.properties.fips)?.count ?? 0 : 0 }))
      .sort((a, b) => Number(b.profiles > 0) - Number(a.profiles > 0)
      || (b.area.properties.count ?? -1) - (a.area.properties.count ?? -1)
      || a.area.properties.fips.localeCompare(b.area.properties.fips))
      .map(({ area, boundary, lines, label, profiles }) => {
        const iconSize = bubbleSize(area.properties.count, profiles)
        const radius = iconSize[0] / 2
        return { area, lines, label, profiles, iconSize, radius, center: boundary.getCenter() }
      })
    let frame: number | undefined

    const update = () => {
      const size = map.getSize()
      const occupied: { point: L.Point; radius: number }[] = []
      const visible = new Set<string>()
      for (const { area, center, lines, label, profiles, iconSize, radius } of candidates) {
        const point = map.latLngToContainerPoint(center)
        if (point.x < radius || point.y < radius || point.x > size.x - radius || point.y > size.y - radius) continue
        if (occupied.some(other => point.distanceTo(other.point) < radius + other.radius + BUBBLE_GAP)) continue
        occupied.push({ point, radius })
        const { fips, count } = area.properties
        visible.add(fips)
        if (markers.has(fips)) continue

        const marker = L.marker(center, {
          icon: markerIcon(count, profiles, iconSize),
          pane: 'county-counts',
          autoPanOnFocus: false,
          riseOnHover: true,
        }).bindTooltip(tooltip(lines, profiles > 0), {
          direction: 'center', offset: [0, 0], className: 'county-marker-tooltip',
        }).on('click', () => onSelect(area)).on('tooltipopen', ({ tooltip: tip }: L.TooltipEvent) => {
          const place = () => placeCountyTooltip(map, tip, center, iconSize)
          place()
          map.on('move zoom resize', place)
          marker.once('tooltipclose', () => map.off('move zoom resize', place))
        }).addTo(bubbles)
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
