import { useEffect, useState } from 'react'
import { TrendChart } from './TrendChart'
import { loadTrends, METRICS, metricSeries, type Trends } from './trendsData'
import './trends.css'

export const SOCIOECONOMIC_TITLE = 'Socioeconomic Trends'

export function SocioeconomicSection({ state }: { state: { fips: string; name: string } }) {
  const [data, setData] = useState<Trends>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadTrends(controller.signal).then(next => {
      if (!controller.signal.aborted) setData(next)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])

  return <section className="socioeconomic" aria-labelledby="trends-title" data-state-fips={state.fips}>
    <h3 id="trends-title">{state.name} trends</h3>
    <p className="trend-context">Statewide data compared with the US. These comparisons do not establish causation.</p>
    {failed ? <div role="alert">
      <p>Socioeconomic trends could not be loaded.</p>
      <button type="button" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>Retry trends</button>
    </div> : !data ? <p role="status">Loading socioeconomic trends…</p>
      : !data.states.has(state.fips) ? <p>No trends data is available for {state.name} in this export.</p>
        : <>
          <ul className="trend-legend" aria-label="Trend chart legend">
            <li><i className="trend-state-swatch" />{state.name}</li>
            <li><i className="trend-us-swatch" />US average</li>
            <li><i className="trend-worse-area" />Worse</li>
            <li><i className="trend-better-area" />Better</li>
            <li><i className="trend-gap" />Incomplete FBI data</li>
          </ul>
          {METRICS.map(metric => <TrendChart key={`${state.fips}:${metric.key}`}
            metric={metric} points={metricSeries(data, state.fips, metric.key)} state={state.name} />)}
          <p className="trend-note">The FBI reporting transition left homicide counts incomplete in 2021–2022.
            {data.states.get(state.fips)?.abbr === 'FL' && ' Florida’s FBI data is sparse and its rate can understate the actual rate.'}
          </p>
          <details className="trend-method"><summary>Data and comparisons</summary>
            <p>The homicide rate uses all reported female homicide victims per 100,000 women. The US rate pools victims and female populations from states with both values, excluding Florida because of sparse reporting. The national map uses a separate 2024 snapshot, and the map’s victim counts require a recorded male offender.</p>
            <p>US poverty, uninsured, and education comparisons weight available state rates by total population. The state percentages measure people in poverty, people under 65 without health insurance, and adults 25+ with a bachelor’s degree or higher. Blank values are left missing.</p>
          </details>
        </>}
  </section>
}
