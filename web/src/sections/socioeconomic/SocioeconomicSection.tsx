import { useEffect, useState } from 'react'
import { TrendChart, type ChartLine } from './TrendChart'
import {
  COUNTY_HOMICIDE_YEARS, loadCountyTrends, loadTrends, METRICS, nationalSeries, stateSeries, countySeries,
  type CountyTrends, type Trends,
} from './trendsData'
import './trends.css'

export const SOCIOECONOMIC_TITLE = 'Socioeconomic Trends'

type Place = { fips: string; name: string }

interface SocioeconomicSectionProps {
  /** The selected state, or null for the national view (all states). */
  state: Place | null
  /** The county selected on the map, if any: adds a county line to every chart. */
  county?: Place
}

export function SocioeconomicSection({ state, county }: SocioeconomicSectionProps) {
  const [data, setData] = useState<Trends>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [counties, setCounties] = useState<CountyTrends | null>()   // undefined = not loaded, null = no file
  const [countyFailed, setCountyFailed] = useState(false)
  const [highlight, setHighlight] = useState<number>()                // hovered year, shared by all charts

  useEffect(() => {
    const controller = new AbortController()
    loadTrends(controller.signal).then(next => {
      if (!controller.signal.aborted) setData(next)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])

  // The county file is only fetched once a county is selected
  useEffect(() => {
    if (!county || counties !== undefined) return
    let active = true
    setCountyFailed(false)
    loadCountyTrends().then(next => { if (active) setCounties(next) })
      .catch(() => { if (active) setCountyFailed(true) })
    return () => { active = false }
  }, [county, counties])

  const national = state === null
  const countyData = county && counties ? counties.get(county.fips) : undefined
  const heading = national ? 'U.S. trends (all states)'
    : countyData ? 'County and statewide trends vs. U.S. average' : 'Statewide trends vs. U.S. average'

  const charts = !data ? [] : METRICS.map(metric => {
    const us = nationalSeries(data, metric.key)
    if (national) {
      return { metric, us: null, lines: [{ kind: 'state', label: 'United States', values: us }] as ChartLine[], focus: null, countyMissing: false }
    }
    const stateValues = stateSeries(data, state.fips, metric.key)
    const lines: ChartLine[] = [{ kind: 'state', label: state.name, values: stateValues }]
    let focus = stateValues, countyMissing = false
    if (county && countyData) {
      const countyValues = countySeries(countyData, data.years, metric.key)
      const label = metric === METRICS[0] && COUNTY_HOMICIDE_YEARS > 1
        ? `${county.name} (${COUNTY_HOMICIDE_YEARS}-yr avg)` : county.name
      lines.push({ kind: 'county', label, values: countyValues })
      if (countyValues.some(value => value !== null)) focus = countyValues
      else countyMissing = true
    }
    return { metric, us, lines, focus, countyMissing }
  })
  const legendLines = charts[0]?.lines ?? []
  const place = national ? 'the United States' : countyData ? `${county!.name}, ${state.name}` : state.name

  return <section className="socioeconomic" aria-labelledby="trends-title" data-state-fips={state?.fips ?? 'US'}
    data-county-fips={countyData ? county!.fips : undefined}>
    <h3 id="trends-title" className="trend-context">{heading}</h3>
    {failed ? <div role="alert">
      <p>Socioeconomic trends could not be loaded.</p>
      <button type="button" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>Retry trends</button>
    </div> : !data ? <p role="status">Loading socioeconomic trends…</p>
      : !national && !data.states.has(state.fips) ? <p>No trends data is available for {state.name} in this export.</p>
        : <>
          <ul className="trend-legend" aria-label="Trend chart legend">
            {legendLines.map(line => <li key={line.kind}><i className={`trend-${line.kind}-swatch`} />
              {line.kind === 'county' ? county!.name : line.label}</li>)}
            {!national && <>
              <li><i className="trend-us-swatch" />US average</li>
              <li><i className="trend-worse-area" />Worse</li>
              <li><i className="trend-better-area" />Better</li>
            </>}
            <li><i className="trend-gap" />Incomplete FBI data</li>
          </ul>
          {charts.map(chart => <TrendChart key={chart.metric.key} metric={chart.metric} years={data.years}
            us={chart.us} lines={chart.lines} focus={chart.focus} place={place}
            highlight={highlight} onHighlight={setHighlight} />)}
          <div className="trend-note">
            {!national && county && countyFailed && <p>County trends could not be loaded.</p>}
            {!national && county && counties === null && <p>County trends data is not included in this build yet.</p>}
            {!national && county && counties && !countyData && <p>No county trends data is available for {county.name}.</p>}
            {charts.filter(chart => chart.countyMissing).map(chart =>
              <p key={chart.metric.key}>No {chart.metric.title.toLowerCase()} data for {county!.name}; that chart shades {state!.name} against the US.</p>)}
            <p>The FBI reporting transition left homicide counts incomplete in 2021–2022.
              {national && ' The US homicide rate leaves out Florida because its FBI data is sparse.'}
              {!national && data.states.get(state.fips)?.abbr === 'FL' && ' Florida’s FBI data is sparse and its rate can understate the actual rate.'}
            </p>
          </div>
          <details className="trend-method"><summary>Data and comparisons</summary>
            <p>These comparisons do not establish causation.</p>
            <p>The homicide rate uses all reported female homicide victims per 100,000 women. The US rate pools victims and female populations from states with both values, excluding Florida because of sparse reporting. The national map uses a separate 2024 snapshot, and the map’s victim counts require a recorded male offender.</p>
            <p>US poverty, uninsured, and education comparisons weight available state rates by total population. The state percentages measure people in poverty, people under 65 without health insurance, and adults 25+ with a bachelor’s degree or higher. Blank values are left missing.</p>
            <p>County lines use SAIPE poverty and SAHIE uninsured rates (every county) and American Community Survey 1-year education and female population (counties with 65,000+ people only). The county homicide rate pools reported victims and women over {COUNTY_HOMICIDE_YEARS} years; the ACS skipped 2020, so that year’s county population is the average of 2019 and 2021. The shading compares the selected county with the US when it has data, otherwise the state.</p>
          </details>
        </>}
  </section>
}
