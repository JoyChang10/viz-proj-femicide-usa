import { useCallback, useEffect, useState } from 'react'
import { DemographicsSection } from './sections/demographics/DemographicsSection'
import { MapSection } from './sections/map/MapSection'
import { SocioeconomicSection } from './sections/socioeconomic/SocioeconomicSection'
import PhotoBannerSection from './sections/photo-banner/PhotoBannerSection'
import OffenderSexCoverage from './sections/demographics/OffenderSexCoverage'
import IntroSection from './sections/intro/IntroSection'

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
      renderTrends={(state, county) => <SocioeconomicSection state={state} county={county} />}
            renderLayout={content => <>
        <header className="site-header">
          <PhotoBannerSection />
          <IntroSection />
        </header>
        <main>
          {content}
          <OffenderSexCoverage />
          <DemographicsSection state={state} onStateChange={selectDemographicsState} embedded />
</main>
      </>}
    />
    <footer>
      <div style={{ marginBottom: 6 }}>
        Femicide is the intentional killing of women because they are women (WHO). U.S. homicide records do not establish gender-based motive, so our main analyses use cases with at least one recorded male offender as a proxy for femicide, not verified gender-motivated killings. Offenders are alleged.{' '}
        <em>Sources: <a href="https://www.who.int/publications/i/item/WHO-RHR-12.38" target="_blank" rel="noreferrer" title="World Health Organization">WHO</a>; <a href="https://www.unwomen.org/sites/default/files/2022-11/Gender-related-killings-of-women-and-girls-improving-data-to-improve-responses-to-femicide-feminicide-en.pdf" target="_blank" rel="noreferrer">UN Women</a>.</em>
      </div>
      <div>
        Homicide records: <a href="https://www.murderdata.org/p/data-docs.html" target="_blank" rel="noreferrer" title="FBI Supplementary Homicide Reports via the Murder Accountability Project (case-level dataset)" aria-label="FBI Supplementary Homicide Reports via the Murder Accountability Project, case-level dataset">FBI SHR via MAP</a> · Individual cases: <a href="https://womencountusa.org/" target="_blank" rel="noreferrer">Women Count USA</a> · Demographics &amp; socioeconomic trends: <a href="https://seer.cancer.gov/popdata/download.html" target="_blank" rel="noreferrer" title="Surveillance, Epidemiology, and End Results Program population estimates" aria-label="Surveillance, Epidemiology, and End Results Program population estimates">SEER</a> · Unidentified women: <a href="https://namus.nij.ojp.gov/" target="_blank" rel="noreferrer" title="National Missing and Unidentified Persons System" aria-label="National Missing and Unidentified Persons System">NamUs</a> · Boundaries &amp; socioeconomic data: <a href="https://www.census.gov/" target="_blank" rel="noreferrer" title="U.S. Census Bureau">U.S. Census</a> · City locations: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>)
      </div>
    </footer>
  </div>
}
