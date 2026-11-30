import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import L from 'leaflet'
import { useMap } from 'react-leaflet'
import type { City } from '../../../shared/types'
import type { AreaFeature, Areas } from '../../../shared/geography'
import { cityRevealZoom, MAX_MAP_ZOOM, type CityClusterIndex } from '../lib/clustering'
import { geographicDisplayArea } from '../lib/mapGeometry'
import { countyAtFocus } from '../lib/semanticZoom'

export type ZoomTransition = { level: 'state' | 'county' | 'city'; id: string; until: number }
export const ZOOM_SETTLE_MS = 460

export function MapControls({ selectedCity, index, focusArea, county, stateOverview, areas, cities, transition,
  onNational, onBackToState, onCloseCity, onCounty, onCity }: {
  selectedCity?: City; index: CityClusterIndex; focusArea?: AreaFeature; county?: AreaFeature
  stateOverview: boolean; areas: Areas; cities: City[]; transition: RefObject<ZoomTransition | undefined>
  onNational: () => void; onBackToState: () => void; onCloseCity: () => void
  onCounty: (area: AreaFeature) => void; onCity: (city: City) => void
}) {
  const map = useMap()
  const configuring = useRef(false)
  const previousFocus = useRef<AreaFeature | undefined>(undefined)
  const stateZoom = useRef(4)
  const countyZoom = useRef(4)
  const cityZoom = useRef(4)
  const cityRef = useRef(selectedCity)
  cityRef.current = selectedCity
  const lastZoom = useRef(map.getZoom())

  useEffect(() => {
    const container = map.getContainer()
    container.setAttribute('role', 'region')
    container.setAttribute('aria-label', 'Interactive state and county map')
    let wheel: { point: L.Point; time: number } | undefined
    const onWheel = (event: WheelEvent) => {
      if (transition.current && performance.now() < transition.current.until) {
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
      wheel = event.deltaY < 0 ? { point: map.mouseEventToContainerPoint(event), time: performance.now() } : undefined
    }
    const zoomEnd = () => {
      const zoom = map.getZoom()
      const direction = zoom - lastZoom.current
      lastZoom.current = zoom
      const intent = wheel
      wheel = undefined
      if (configuring.current || (transition.current && performance.now() < transition.current.until)) return
      if (direction < -0.001) {
        if (selectedCity && zoom <= Math.max(map.getMinZoom(), cityZoom.current - 0.95) + 0.001) onCloseCity()
        else if (county && !selectedCity && zoom <= Math.max(map.getMinZoom(), countyZoom.current - 0.95) + 0.001) onBackToState()
        else if (!county && !selectedCity && zoom <= map.getMinZoom() + 0.001) onNational()
        return
      }
      if (direction <= 0.001 || !intent || performance.now() - intent.time > 260) return
      const { point } = intent
      const size = map.getSize()
      const radius = Math.max(16, Math.min(size.x, size.y) * 0.09)
      if (point.x < radius || point.y < radius || point.x > size.x - radius || point.y > size.y - radius) return
      if (stateOverview && zoom >= stateZoom.current + 1.2) {
        const samples = [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius],
          [radius, radius], [-radius, radius], [radius, -radius], [-radius, -radius]].map(([dx, dy]) => {
          const { lng, lat } = map.containerPointToLatLng(point.add(L.point(dx, dy)))
          return [lng, lat]
        })
        const target = countyAtFocus(areas.features, samples)
        if (target) {
          transition.current = { level: 'county', id: target.properties.fips, until: performance.now() + ZOOM_SETTLE_MS }
          onCounty(target)
        }
      } else if (county && !selectedCity && zoom >= Math.max(8.5, Math.min(MAX_MAP_ZOOM, countyZoom.current + 0.55))) {
        const bounds = map.getBounds()
        const visible = cities.filter(city => bounds.contains([city.latitude, city.longitude]))
        if (visible.length !== 1) return
        const [target] = visible
        const location = map.latLngToContainerPoint([target.latitude, target.longitude])
        if (point.distanceTo(location) > Math.min(size.x, size.y) * 0.23) return
        transition.current = { level: 'city', id: target.id, until: performance.now() + ZOOM_SETTLE_MS }
        onCity(target)
      }
    }
    container.addEventListener('wheel', onWheel, { capture: true, passive: false })
    map.on('zoomend', zoomEnd)
    return () => {
      container.removeEventListener('wheel', onWheel, true)
      map.off('zoomend', zoomEnd)
    }
  }, [map, stateOverview, county, selectedCity, areas, cities, transition, onNational, onBackToState, onCloseCity, onCounty, onCity])

  useLayoutEffect(() => {
    const container = map.getContainer()
    const bounds = focusArea && L.geoJSON(geographicDisplayArea(focusArea)).getBounds()
    const fitArea = () => {
      if (!bounds) return
      configuring.current = true
      map.setMinZoom(1)
      map.setMaxBounds(L.latLngBounds([]))
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 8, animate: false })
      map.setMaxBounds(bounds.pad(0.35))
      stateZoom.current = map.getZoom()
      map.setMinZoom(Math.max(1, stateZoom.current - 1))
      lastZoom.current = map.getZoom()
      configuring.current = false
    }
    map.invalidateSize({ animate: false })
    if (stateOverview || previousFocus.current !== focusArea) fitArea()
    previousFocus.current = focusArea

    let width = container.clientWidth
    let height = container.clientHeight
    const observer = new ResizeObserver(() => {
      if (width === container.clientWidth && height === container.clientHeight) return
      width = container.clientWidth
      height = container.clientHeight
      if (!width || !height) return
      map.invalidateSize({ animate: false })
      if (stateOverview) fitArea()
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [map, focusArea, stateOverview])

  useEffect(() => {
    if (!county) return
    const bounds = L.geoJSON(geographicDisplayArea(county)).getBounds()
    if (cityRef.current) {
      // County boundaries can finish loading after a city search has focused the map.
      countyZoom.current = Math.min(8, map.getBoundsZoom(bounds, false, L.point(72, 72)))
      return
    }
    configuring.current = true
    if (!(transition.current?.level === 'county' && transition.current.id === county.properties.fips && performance.now() < transition.current.until)) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 8, animate: false })
    }
    countyZoom.current = map.getZoom()
    lastZoom.current = map.getZoom()
    configuring.current = false
  }, [map, county, transition])

  useEffect(() => {
    if (!selectedCity) return
    configuring.current = true
    if (!(transition.current?.level === 'city' && transition.current.id === selectedCity.id && performance.now() < transition.current.until)) {
      const longitude = focusArea?.properties.state_abb === 'AK' && selectedCity.longitude > 0 ? selectedCity.longitude - 360 : selectedCity.longitude
      map.setView([selectedCity.latitude, longitude], cityRevealZoom(index, { ...selectedCity, longitude }, map.getZoom()), { animate: false })
    }
    cityZoom.current = map.getZoom()
    lastZoom.current = map.getZoom()
    configuring.current = false
  }, [map, selectedCity, index, focusArea, transition])
  return null
}
