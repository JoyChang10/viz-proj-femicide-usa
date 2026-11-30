import { useEffect } from 'react'
import L from 'leaflet'
import { useMap } from 'react-leaflet'
import type { AreaFeature, Areas } from '../../../shared/geography'
import { number } from '../../../shared/format'

const BUBBLE_DIAMETER = 32
const BUBBLE_GAP = 3

function tooltip(label: string) {
  const element = document.createElement('span')
  element.textContent = label
  return element
}

export function GeographicBoundaries({ areas, level, showCounts, selectedCounty, onSelect }: {
  areas: Areas
  level: 'state' | 'county'
  showCounts: boolean
  selectedCounty?: string
  onSelect: (area: AreaFeature) => void
}) {
  const map = useMap()

  useEffect(() => {
    const anchors: { area: AreaFeature; boundary: L.Polygon; label: string }[] = []
    const layer = L.geoJSON(areas, {
      style: feature => {
        const selected = feature?.properties.fips === selectedCounty
        return {
          color: selected ? 'var(--gold)' : 'var(--map-boundary)',
          weight: selected ? 2.5 : 0.85,
          fillColor: 'var(--map-land)',
          fillOpacity: showCounts ? 0.82 : 0.24,
        }
      },
      onEachFeature: (feature, areaLayer) => {
        const area = feature as AreaFeature
        const { fips, name, state_abb, count } = area.properties
        const label = `${level === 'county' ? `${name}, ${state_abb}` : name} · ${count === null ? 'No reported data' : `${number(count)} reported victims (FBI SHR)`}`
        const activate = () => onSelect(area)
        const boundary = areaLayer as L.Polygon
        anchors.push({ area, boundary, label })
        boundary.bindTooltip(tooltip(label), { sticky: true }).on({
          click: activate,
          mouseover: () => boundary.setStyle({ color: 'var(--gold)', weight: 2.5 }),
          mouseout: () => layer.resetStyle(boundary),
        })
        boundary.on('add', () => {
          const element = boundary.getElement()
          if (!element) return
          element.setAttribute('data-area-fips', fips)
          element.setAttribute('data-count', count === null ? 'missing' : String(count))
          element.setAttribute('data-level', level)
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
          element.addEventListener('keydown', onKeyDown)
          boundary.once('remove', () => element.removeEventListener('keydown', onKeyDown))
        })
      },
    }).addTo(map)

    if (!showCounts) return () => { layer.remove() }

    const bubbles = L.layerGroup().addTo(map)
    const markers = new Map<string, L.Marker>()
    const candidates = anchors.sort((a, b) => (b.area.properties.count ?? -1) - (a.area.properties.count ?? -1)
      || a.area.properties.fips.localeCompare(b.area.properties.fips))
      .map(({ area, boundary, label }) => ({ area, label, center: boundary.getCenter() }))
    const radius = BUBBLE_DIAMETER / 2
    let frame: number | undefined

    const update = () => {
      const size = map.getSize()
      const occupied: L.Point[] = []
      const visible = new Set<string>()
      for (const { area, center, label } of candidates) {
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
          icon: L.divIcon({ className: 'county-count-marker', html: text, iconSize: [BUBBLE_DIAMETER, BUBBLE_DIAMETER] }),
          autoPanOnFocus: false,
          riseOnHover: true,
        }).bindTooltip(tooltip(label)).on('click', () => onSelect(area)).addTo(bubbles)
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
  }, [map, areas, level, showCounts, selectedCounty, onSelect])

  return null
}
