import { useCallback, useEffect, useState } from 'react'
import { DemographicsSection } from './sections/demographics/DemographicsSection'
import { MapSection } from './sections/map/MapSection'
import { SocioeconomicSection } from './sections/socioeconomic/SocioeconomicSection'
import { FBI_COUNT_SOURCE } from './shared/geography'
import JaneDoeSection from './sections/jane-doe/JaneDoeSection'
import PhotoBannerSection from './sections/photo-banner/PhotoBannerSection'
import OffenderSexCoverage from './sections/demographics/OffenderSexCoverage'

function updateStateUrl(fips?: string) {
  const url = new URL(window.location.href)
  url.searchParams.delete('analysis')
  if (fips) url.searchParams.set('state', fips)
  else url.searchParams.delete('state')
  window.history.replaceState(window.history.state, '', url)
}

export default function App() {
  const [state, setState] = useState(() => new URLSearchParams(window.location.search).get('state'))
  const selectState = useCallback((fips?: string) => {
    setState(fips ?? null)
    updateStateUrl(fips)
  }, [])
  // Only demographics-initiated state changes reset map drilldowns.
  const [externalStateVersion, setExternalStateVersion] = useState(0)
  const selectDemographicsState = useCallback((fips?: string) => {
    selectState(fips)
    setExternalStateVersion(version => version + 1)
  }, [selectState])
  useEffect(() => {
    // Older analysis links open the same state in the integrated dashboard.
    const params = new URLSearchParams(window.location.search)
    if (params.has('analysis')) updateStateUrl(params.get('state') ?? undefined)
  }, [])

  return <div className="app">
    <MapSection
      stateFips={state}
      externalStateChangeVersion={externalStateVersion}
      onStateChange={selectState}
      renderTrends={state => <SocioeconomicSection state={state} />}
      renderLayout={content => <>
        <header className="site-header">
          <PhotoBannerSection />
          <h1>Femicide in the U.S.</h1>
          <p className="site-intro">Exploring femicide in the United States through national homicide records and individually documented cases spanning the 1950s to 2026.</p>
        </header>
        <main>
  {content}
  <OffenderSexCoverage />
          <DemographicsSection state={state} onStateChange={selectDemographicsState} embedded />

  <div className="jane-doe-footer">
    <JaneDoeSection />
  </div>
</main>
      </>}
    />
    <footer>Counts: {FBI_COUNT_SOURCE} · Individual cases: <a href="https://womencountusa.org/" target="_blank" rel="noreferrer">Women Count USA</a> · Boundaries: <a href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" target="_blank" rel="noreferrer">U.S. Census Bureau</a> · City locations: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>)</footer>
  </div>
}
