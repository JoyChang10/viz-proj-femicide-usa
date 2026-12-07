import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import 'leaflet/dist/leaflet.css'
import './map.css'
import { CityMap } from './components/CityMap'
import { VictimProfile } from './components/VictimProfile'
import { VictimDotGrid } from './components/VictimDotGrid'
import { CityProfileSearch } from './components/CityProfileSearch'
import { GeographySearch } from './components/GeographySearch'
import { GeographicStatistics } from './components/GeographicStatistics'
import { Tooltip } from '../../shared/components/Tooltip'
import { loadCases, loadIndex } from '../../shared/data'
import { number } from '../../shared/format'
import { FBI_COUNT_SOURCE, loadGeography, loadCounties, type GeographyData, type AreaFeature, type Areas } from '../../shared/geography'
import type { City, DataIndex, VictimCase } from '../../shared/types'

const EMPTY_AREAS: Areas = { type: 'FeatureCollection', features: [] }
const EMPTY_CITIES: City[] = []

interface MapSectionProps {
  stateFips?: string | null
  externalStateChangeVersion?: number
  onStateChange?: (stateFips?: string) => void
  /** Socioeconomic trends for the selected state (and county), or for the whole country when state is null. */
  renderTrends?: (state: { fips: string; name: string } | null, county?: { fips: string; name: string }) => ReactNode
  renderLayout?: (content: ReactNode) => ReactNode
}

export function MapSection({ stateFips, onStateChange, externalStateChangeVersion, renderTrends, renderLayout }: MapSectionProps) {
  const [data, setData] = useState<DataIndex>()
  const [geo, setGeo] = useState<GeographyData>()
  const state = geo?.states.features.find(area => area.properties.fips === stateFips)
  const [panel, setPanel] = useState<'trends' | 'profiles'>('trends')
  const [countyFips, setCountyFips] = useState<string>()
  const [counties, setCounties] = useState<Areas>()
  const county = counties?.features.find(area => area.properties.fips === countyFips)
  const [countyError, setCountyError] = useState<string | null>(null)
  const [countyAttempt, setCountyAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [indexAttempt, setIndexAttempt] = useState(0)
  const [city, setCity] = useState<City>()
  const [cases, setCases] = useState<VictimCase[]>([])
  const [loadingCases, setLoadingCases] = useState(false)
  const [caseError, setCaseError] = useState<string | null>(null)
  const [caseAttempt, setCaseAttempt] = useState(0)
  const [record, setRecord] = useState<VictimCase>()
  const [selectedCaseId, setSelectedCaseId] = useState<string>()
  const [resetVersion, setResetVersion] = useState(0)
  const cityScroll = useRef<HTMLDivElement>(null)
  const savedScroll = useRef(0)
  const returnFocus = useRef<HTMLElement | null>(null)
  const getCityScroll = useCallback(() => cityScroll.current?.querySelector<HTMLElement>('.victim-dot-grid') ?? cityScroll.current, [])
  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    Promise.all([loadIndex(controller.signal), loadGeography(controller.signal)]).then(([next, geography]) => {
      if (controller.signal.aborted) return
      setData(next)
      setGeo(geography)
    }).catch((err: Error) => { if (err.name !== 'AbortError') setError(err.message) })
    return () => controller.abort()
  }, [indexAttempt])
  useEffect(() => {
    setCounties(undefined); setCountyError(null)
    if (!state) return
    const controller = new AbortController()
    loadCounties(state.properties.fips, controller.signal).then(next => {
      if (!controller.signal.aborted) setCounties(next)
    }).catch((err: Error) => { if (!controller.signal.aborted) setCountyError(err.message) })
    return () => controller.abort()
  }, [state?.properties.fips, countyAttempt])
  useEffect(() => {
    if (!city) { setCases([]); return }
    const controller = new AbortController()
    setCases([]); setCaseError(null); setLoadingCases(true)
    loadCases(city.id, controller.signal).then(nextCases => {
      if (controller.signal.aborted) return
      setCases(nextCases)
      if (nextCases.length === 1) { setSelectedCaseId(nextCases[0].id); setRecord(nextCases[0]) }
    }).catch((err: Error) => {
      if (!controller.signal.aborted && err.name !== 'AbortError') setCaseError(err.message)
    }).finally(() => { if (!controller.signal.aborted) setLoadingCases(false) })
    return () => controller.abort()
  }, [city, caseAttempt])
  const selectRecord = useCallback((next: VictimCase) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    savedScroll.current = getCityScroll()?.scrollTop ?? 0
    setSelectedCaseId(next.id); setRecord(next)
  }, [getCityScroll])
  const closeCity = useCallback(() => {
    setRecord(undefined); setCity(undefined); setCases([]); setSelectedCaseId(undefined)
    setCaseError(null); setLoadingCases(false); savedScroll.current = 0; returnFocus.current = null
  }, [])
  // If the user selects a new state from demographics, also clear any stale
  // county/city drilldown. Selections made directly on the map remain unchanged.
  const lastExternalVersion = useRef(externalStateChangeVersion)
  useEffect(() => {
  if (lastExternalVersion.current === externalStateChangeVersion) return
  lastExternalVersion.current = externalStateChangeVersion
  closeCity()
  setCountyFips(undefined)
  setCounties(undefined)
  setPanel('trends')
}, [externalStateChangeVersion, closeCity])
  const selectCity = useCallback((next: City) => {
    if (next.id === city?.id) return
    setPanel('profiles')
    returnFocus.current = null
    setRecord(undefined); setSelectedCaseId(undefined)
    setCases([]); setCaseError(null); setLoadingCases(true)
    setCity(next); savedScroll.current = 0
    const scroll = getCityScroll()
    if (scroll) scroll.scrollTop = 0
  }, [city?.id, getCityScroll])
  const closeProfile = useCallback(() => {
    if (city?.caseCount === 1) closeCity()
    else setRecord(undefined)
  }, [city?.caseCount, closeCity])
  useEffect(() => {
    if (!record) {
      const scroll = getCityScroll()
      if (scroll) scroll.scrollTop = savedScroll.current
      if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true })
    }
  }, [record, getCityScroll])
  const countyProfiles = useMemo(() => {
    const inventory = new Map<string, { cities: City[]; count: number }>()
    if (!geo || !data) return inventory
    for (const candidate of data.cities) {
      const fips = geo.cityCounty[candidate.id]
      if (!fips) continue
      const entry = inventory.get(fips) ?? { cities: [], count: 0 }
      entry.cities.push(candidate)
      entry.count += candidate.caseCount
      inventory.set(fips, entry)
    }
    return inventory
  }, [geo, data])
  const selectState = useCallback((next: AreaFeature) => {
    if (next.properties.fips === stateFips) return
    closeCity(); setCountyFips(undefined); setCounties(undefined); setPanel('trends')
    onStateChange?.(next.properties.fips)
  }, [closeCity, onStateChange, stateFips])
  const selectCounty = useCallback((next: AreaFeature) => {
    if (next.properties.fips === countyFips) return
    // Open Individual Profiles when the county has documented cases; otherwise stay on its trends
    const hasProfiles = (countyProfiles.get(next.properties.fips)?.count ?? 0) > 0
    closeCity(); setCountyFips(next.properties.fips); setPanel(hasProfiles ? 'profiles' : 'trends')
  }, [closeCity, countyFips, countyProfiles])
  const onSelectArea = useCallback((next: AreaFeature) => {
    if (state) selectCounty(next)
    else selectState(next)
  }, [state, selectCounty, selectState])
  const reset = useCallback(() => {
    closeCity(); setCountyFips(undefined); setCounties(undefined); setResetVersion(v => v + 1); setPanel('trends')
    onStateChange?.()
  }, [closeCity, onStateChange])
  const backToState = useCallback(() => {
    closeCity(); setCountyFips(undefined)
  }, [closeCity])
  const countyInventory = countyFips ? countyProfiles.get(countyFips) : undefined
  const visibleCities = useMemo(() => countyFips ? countyInventory?.cities ?? EMPTY_CITIES : city ? [city] : EMPTY_CITIES,
    [countyFips, countyInventory, city])
  const profileCount = countyInventory?.count ?? 0
  const countyOptions = useMemo(() => (counties?.features ?? []).map(area => ({
    value: area.properties.fips,
    label: area.properties.name,
    detail: area.properties.count === null ? 'No data' : `${number(area.properties.count)} reported victims`,
    area,
  })).sort((a, b) => a.label.localeCompare(b.label)), [counties])
  const countyCityOptions = useMemo(() => (countyInventory?.cities ?? EMPTY_CITIES)
    .filter(candidate => candidate.caseCount > 0)
    .map(candidate => ({ value: candidate.id, label: candidate.label, city: candidate }))
    .sort((a, b) => a.label.localeCompare(b.label)), [countyInventory])
  const years = geo ? `${geo.metadata.yearMin}–${geo.metadata.yearMax}` : ''
  const areas = state ? counties ?? EMPTY_AREAS : geo?.states ?? EMPTY_AREAS
  const showTrends = (!!state || !city) && panel === 'trends' && !!renderTrends   // national view included
  const statsArea = county ?? state
  const reportedCount = statsArea ? statsArea.properties.count : geo?.metadata.count ?? null
  const selectableStates = geo?.states.features.filter(area => Number(area.properties.fips) <= 56)
  const content = !data || !geo ? <div className="loading-state" role={error ? 'alert' : 'status'}>
      {error ? <><h2>Data could not be loaded</h2><p>{error}</p><button onClick={() => setIndexAttempt(v => v + 1)}>Retry loading</button></> : 'Loading geographic data…'}
    </div> : <>
      <div className="map-controls" role="group" aria-label="Map exploration controls">
        <Tooltip text="Explore socioeconomic trends and individual victim profiles." className="map-control state-picker">
          {descriptionId => <>
            <label className="sr-only" htmlFor="state-select">Explore a state</label>
            <svg className="toolbar-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.25" />
            </svg>
            <select className="site-control site-select" id="state-select" value={state && selectableStates?.includes(state) ? state.properties.fips : ''} aria-describedby={descriptionId} onChange={event => {
              const next = selectableStates?.find(f => f.properties.fips === event.target.value)
              if (next) selectState(next)
            }}>
              <option value="" disabled>Explore a state</option>
              {selectableStates?.sort((a, b) => a.properties.name.localeCompare(b.properties.name)).map(f => <option key={f.properties.fips} value={f.properties.fips}>{f.properties.name}</option>)}
            </select>
          </>}
        </Tooltip>
        <CityProfileSearch key={resetVersion} cities={data.cities} associations={geo.cityCounty}
          selectedCity={city} state={state} county={county} onSelect={next => {
          if (next.id === city?.id) return
          const targetCountyFips = geo.cityCounty[next.id]
          const targetState = geo.states.features.find(area => targetCountyFips
            ? area.properties.fips === targetCountyFips.slice(0, 2)
            : area.properties.state_abb === next.label.slice(-2))
          if (targetState !== state) {
            setCounties(undefined)
            onStateChange?.(targetState?.properties.fips)
          }
          setCountyFips(targetCountyFips)
          selectCity(next)
        }} />
        <button type="button" className="site-control site-reset reset-button" onClick={reset}>
          <svg className="toolbar-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 9a7.5 7.5 0 1 1-.15 5.5M5 4v5h5" />
          </svg>
          Reset Map
        </button>
      </div>
      <div className="explorer">
        <CityMap cities={data.cities} visibleCities={visibleCities} selectedCity={city} onSelect={selectCity} resetVersion={resetVersion}
          areas={areas} nationalStates={geo.states} state={state} county={county} countyProfiles={countyProfiles} onSelectArea={onSelectArea}
          onNational={reset} onBackToState={backToState} onCloseCity={closeCity} />
        <aside className="explorer-sidebar" aria-label="Geographic statistics and individual profiles">
          {state && <nav className="geo-navigation" aria-label="Map navigation">
            <button type="button" onClick={reset}><span aria-hidden="true">←</span><span>All States</span></button>
            {county && <button type="button" data-tooltip={state.properties.name} onClick={backToState}>
              <span aria-hidden="true">←</span><span>{state.properties.name}</span>
            </button>}
            {city && <button type="button" data-tooltip={county?.properties.name ?? state.properties.name}
              aria-label={county?.properties.name ?? state.properties.name} onClick={closeCity}>
              <span aria-hidden="true">←</span><span>{county?.properties.name.replace(/ County$/, '') ?? state.properties.name}</span>
            </button>}
          </nav>}
          {(county || !city || showTrends) && <GeographicStatistics key={statsArea?.properties.fips}
            name={statsArea?.properties.name ?? 'National victim count'} reported={reportedCount} years={years}
            profiles={county ? { count: profileCount, cities: visibleCities.length } : undefined} />}
          {renderTrends && <div className="panel-control" role="group" aria-label="Information view">
            <button type="button" className="view-tab" aria-pressed={showTrends} aria-controls="trends-panel" onClick={() => setPanel('trends')}>Socioeconomic Trends</button>
            <button type="button" className="view-tab" aria-pressed={!showTrends} aria-controls="profiles-panel" onClick={() => setPanel('profiles')}>Individual Profiles</button>
          </div>}
          {state && (!city || countyFips) && (countyError
            ? <div className="county-status" role="alert"><p>{countyError}</p><button onClick={() => setCountyAttempt(v => v + 1)}>Retry counties</button></div>
            : !counties ? <p className="county-status" role="status">Loading counties…</p>
              : !counties.features.length && <p className="county-status">County boundaries are unavailable for this territory.</p>)}
          {renderTrends && <div className="sidebar-scroll trends-scroll" id="trends-panel"
            role="region" aria-label="Socioeconomic trend charts" tabIndex={0} hidden={!showTrends}>
            {renderTrends(state ? state.properties : null, county?.properties)}
          </div>}
          <div className="profiles-pane" id="profiles-panel" hidden={showTrends}>
            <div className="sidebar-scroll" ref={cityScroll} hidden={!!record}>
            {city ? <VictimDotGrid key={city.id} city={city} cases={cases} loading={loadingCases} error={caseError}
              selectedId={selectedCaseId} onClose={closeCity} onRetry={() => setCaseAttempt(v => v + 1)} onSelect={selectRecord} /> : <>
              {!state ? <p className="muted exploration-note">Select a state or zoom in over it to explore its counties. Use city search to go directly to documented cases.</p>
                : <div className="state-profile-guide">
                  <p><strong>Behind every number is a person.</strong></p>
                  <p>{!county ? "Select a county to explore individual victims' stories."
                    : countyCityOptions.length ? 'Choose a city or select a gold pin on the map to explore individual stories.'
                      : 'No individual profiles available.'}</p>
                  {!county && countyOptions.length > 0 && <GeographySearch label="Choose a county" suggestionsLabel="County suggestions"
                    groups={[{ options: countyOptions }]} onSelect={option => selectCounty(option.area)} />}
                  {county && !showTrends && countyCityOptions.length > 0 &&
                    <GeographySearch key={county.properties.fips} label="Choose a city" suggestionsLabel="City suggestions in this county"
                      groups={[{ options: countyCityOptions }]} onSelect={option => selectCity(option.city)} />}
                </div>}
            </>}
            </div>
            {record && <div className="sidebar-scroll profile-scroll"><VictimProfile record={record} onClose={closeProfile} /></div>}
          </div>
        </aside>
      </div>
      <div className="method-note">
        <p>{!state && !city
          ? 'State shading shows annual rates per 100,000 women. The national victim count is a separate statistic for the period shown in the sidebar. Missing data is not zero.'
          : state && !county && !city ? 'Use Choose a county in Individual Profiles to reach counties whose circles overlap.'
            : county ? 'Select a surrounding county circle to switch counties.'
              : 'Use city search to find other available victim profiles.'}</p>
        <details><summary>Sources, geography, and limitations</summary>
          {!state && !city && <p><strong>State rates</strong> use reported female homicide victims divided by the same year’s female population, multiplied by 100,000. The map shows the latest year in the supplied state-rate dataset. The rate includes female victims regardless of recorded offender sex and does not establish gender motivation.</p>}
          <p><strong>{FBI_COUNT_SOURCE} ({years})</strong> provide reported female homicide victim records with at least one recorded male offender. Like the demographics section, these counts include qualifying source rows in the 50 U.S. states and Washington, D.C. State totals include records whose county could not be mapped. Reporting coverage varies, and unreported county-years remain unfilled.</p>
          <p><strong>Women Count USA (1950s–2026)</strong> provides the selected documented cases available through city search and profile markers. The datasets have not been matched or deduplicated across sources, and some cases may appear in both. Each dataset has its own coverage and definitions.</p>
          <p>County boundaries: 2010 Census geography, with a 2024 Guam supplement. Historical FIPS codes are retained; these are not year-specific boundaries. No historical counts were reassigned to current counties.</p>
          <p>Individual profiles are assigned to counties using representative city locations. Cities can span county borders, and these assignments do not verify the county of an incident. {number(data.metadata.unmappedCases)} original records have no resolved city location, and {number(geo.metadata.unassignedCities)} mapped cities could not be reliably associated with this county geography.</p>
          <p>Some nearby city pins form clusters. Select a cluster to zoom, or use city search to go directly to a city.</p>
          <p>These profiles remain accessible by city without implying an incident county.</p>
        </details>
      </div>
    </>
  return renderLayout ? renderLayout(content) : <section>{content}</section>
}
