import { useEffect } from 'react'
import { DemographicsSection, DEMOGRAPHICS_TITLE } from './sections/demographics/DemographicsSection'
import { MapSection } from './sections/map/MapSection'
import { SocioeconomicSection, SOCIOECONOMIC_TITLE } from './sections/socioeconomic/SocioeconomicSection'
import { Tooltip } from './shared/components/Tooltip'
import { FBI_COUNT_SOURCE } from './shared/geography'

const analysisPages = [
  {
    id: 'socioeconomic-trends',
    title: SOCIOECONOMIC_TITLE,
    description: 'Explore homicide rates alongside changes in socioeconomic conditions.',
    Section: SocioeconomicSection,
  },
  {
    id: 'victim-demographics',
    title: DEMOGRAPHICS_TITLE,
    description: "Explore patterns in victims' age, race, and other demographic characteristics.",
    Section: DemographicsSection,
  },
]

function renderStateLinks(state: string) {
  return analysisPages.map(({ id, title, description }) => <Tooltip key={id} text={description} className="analysis-tooltip">
    {descriptionId => <a className="primary-action analysis-link" href={`?${new URLSearchParams({ state, analysis: id })}`}
      aria-describedby={descriptionId}>
      {title}
    </a>}
  </Tooltip>)
}

function updateStateUrl(fips?: string) {
  const url = new URL(window.location.href)
  if (fips) url.searchParams.set('state', fips)
  else url.searchParams.delete('state')
  window.history.replaceState(window.history.state, '', url)
}

export default function App() {
  const params = new URLSearchParams(window.location.search)
  const state = params.get('state')
  const analysis = analysisPages.find(page => page.id === params.get('analysis'))

  useEffect(() => {
    if (analysis) document.title = `${analysis.title} | Femicide in the U.S.`
  }, [analysis])

  if (analysis) {
    const { Section } = analysis
    return <main className="app analysis-placeholder"><Section state={state} /></main>
  }

  return <div className="app">
    <MapSection
      initialState={state}
      onStateChange={updateStateUrl}
      renderStateLinks={renderStateLinks}
      renderLayout={(content, resetControl) => <>
        <header className="site-header">
          <div>
            <h1>Femicide in the U.S.</h1>
            <p className="site-intro">Exploring femicide in the United States through national homicide records and individually documented cases spanning the 1950s to 2026.</p>
          </div>
          {resetControl}
        </header>
        <main>{content}</main>
      </>}
    />
    <footer>Counts: {FBI_COUNT_SOURCE} · Individual cases: <a href="https://womencountusa.org/" target="_blank" rel="noreferrer">Women Count USA</a> · Boundaries: <a href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" target="_blank" rel="noreferrer">U.S. Census Bureau</a> · City locations: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>)</footer>
  </div>
}
