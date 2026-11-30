import { useMemo, useRef, useState } from 'react'
import { GeoJSON, MapContainer, TileLayer } from 'react-leaflet'
import type { City } from '../../../shared/types'
import { ClusteredCityMarkers } from './ClusteredCityMarkers'
import { createCityClusterIndex, MAX_MAP_ZOOM } from '../lib/clustering'
import type { AreaFeature, Areas } from '../../../shared/geography'
import { geographicDisplayArea, geographicDisplayAreas } from '../lib/mapGeometry'
import { GeographicBoundaries } from './GeographicBoundaries'
import { NationalOverview } from './NationalOverview'
import { MapControls, ZOOM_SETTLE_MS, type ZoomTransition } from './MapControls'

const tileUrl = import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const tileAttribution = import.meta.env.VITE_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

export function CityMap({ cities, visibleCities, onSelect, selectedCity, resetVersion, areas, nationalStates, state, county, countyProfiles, onSelectArea, onNational, onBackToState, onCloseCity }: {
  cities: City[]; visibleCities: City[]; onSelect: (city: City) => void; selectedCity?: City; resetVersion: number
  areas: Areas; nationalStates: Areas; state?: AreaFeature; county?: AreaFeature
  countyProfiles: ReadonlyMap<string, { count: number }>
  onSelectArea: (area: AreaFeature) => void; onNational: () => void; onBackToState: () => void; onCloseCity: () => void
}) {
  const transition = useRef<ZoomTransition | undefined>(undefined)
  const overview = !state && !selectedCity
  const stateOverview = !!state && !county && !selectedCity
  const detailed = !!county || !!selectedCity
  const focusArea = state ?? nationalStates.features.find(f => f.properties.state_abb === selectedCity?.label.slice(-2))
  const displayCities = useMemo(() => focusArea?.properties.state_abb === 'AK'
    ? visibleCities.map(c => c.longitude > 0 ? { ...c, longitude: c.longitude - 360 } : c)
    : visibleCities, [visibleCities, focusArea?.properties.state_abb])
  const index = useMemo(() => createCityClusterIndex(displayCities), [displayCities])
  const displayAreas = useMemo(() => geographicDisplayAreas(areas), [areas])
  const outline = useMemo(() => state && geographicDisplayArea(state), [state])
  const [tileError, setTileError] = useState(false)
  const tileEvents = useMemo(() => ({ tileerror: () => setTileError(true), tileload: () => setTileError(false) }), [])
  return <div className={`map-frame${overview ? ' national-frame' : stateOverview ? ' state-frame' : ''}`}>
    {overview ? <NationalOverview key={resetVersion} areas={nationalStates} onSelect={onSelectArea} onZoomSelect={area => {
      transition.current = { level: 'state', id: area.properties.fips, until: performance.now() + ZOOM_SETTLE_MS }
      onSelectArea(area)
    }} /> : <MapContainer
      key={resetVersion} center={[38, -98]} zoom={4} minZoom={1} maxZoom={MAX_MAP_ZOOM}
      maxBoundsViscosity={1} scrollWheelZoom keyboard zoomAnimation={false} markerZoomAnimation={false} fadeAnimation={false}
      zoomSnap={0} wheelPxPerZoomLevel={60} className="city-map">
      {detailed && <TileLayer url={tileUrl} attribution={tileAttribution} maxZoom={MAX_MAP_ZOOM} noWrap eventHandlers={tileEvents} />}
      <GeographicBoundaries areas={displayAreas} level={state ? 'county' : 'state'} stateOverview={stateOverview}
        selectedCounty={county?.properties.fips} countyProfiles={countyProfiles} onSelect={onSelectArea} />
      {stateOverview && outline && <GeoJSON key={outline.properties.fips} data={outline} interactive={false}
        style={{ className: 'state-outline', color: 'var(--map-boundary)', weight: 1.4, fill: false }} />}
      {detailed && <ClusteredCityMarkers index={index} cities={displayCities} scaleCities={cities} onSelect={onSelect} selectedId={selectedCity?.id} />}
      <MapControls selectedCity={selectedCity} index={index} focusArea={focusArea} county={county}
        stateOverview={stateOverview} areas={displayAreas} cities={displayCities} transition={transition}
        onNational={onNational} onBackToState={onBackToState} onCloseCity={onCloseCity} onCounty={onSelectArea} onCity={onSelect} />
    </MapContainer>}
    {!overview && <p className="marker-key">
      {state && <span><i className="county-key" aria-hidden="true" />FBI reported victims by county · — No data</span>}
      {detailed && visibleCities.length > 0 && <span><i className="profile-key" aria-hidden="true" />Women Count USA documented profiles by city</span>}
    </p>}
    {detailed && tileError && <p className="tile-warning" role="status">Some background tiles could not load. Geographic data remains available.</p>}
  </div>
}
