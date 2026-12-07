import { useEffect, useMemo, useState } from 'react'
import './national-trend.css'

type YearRow = {
  year: number
  victimRecords: number
  femalePopulation: number
  rate: number
}

type EventMarker = {
  label: string
  year: number
  kind: 'policy' | 'shock'
  slug: string
  description: string
  sourceUrl: string
}

// Seven historical events from Paulami's original Analysis 6 chart.
// Their dates offer context, not evidence of causation.
const EVENTS: EventMarker[] = [
  {
    label: 'Violence Against Women Act and Brady Act', year: 1994, kind: 'policy', slug: 'vawa',
    description: 'The Violence Against Women Act expanded responses to domestic and sexual violence. The Brady Act introduced handgun background-check requirements; passed in 1993, its initial provisions took effect in 1994.',
    sourceUrl: 'https://www.justice.gov/ovw/violence-against-women-act',
  },
  {
    label: 'Lautenberg Amendment', year: 1996, kind: 'policy', slug: 'lautenberg',
    description: 'Prohibited firearm possession by people convicted of qualifying misdemeanor domestic-violence offenses.',
    sourceUrl: 'https://www.justice.gov/jm/jm-9-60000-protection-individual',
  },
  {
    label: 'Assault weapons ban expires', year: 2004, kind: 'policy', slug: 'ban',
    description: 'The ten-year federal ban covering certain semiautomatic firearms and large-capacity magazines expired.',
    sourceUrl: 'https://www.congress.gov/crs_external_products/RL/PDF/RL32585/RL32585.4.pdf',
  },
  {
    label: 'Great Recession', year: 2008, kind: 'shock', slug: 'recession',
    description: 'Major economic downturn lasting from December 2007 through June 2009.',
    sourceUrl: 'https://www.federalreservehistory.org/essays/great-recession-of-200709',
  },
  {
    label: 'Affordable Care Act coverage expansion', year: 2014, kind: 'policy', slug: 'aca',
    description: 'Major Affordable Care Act coverage expansions began, including insurance marketplaces and Medicaid expansion in participating states.',
    sourceUrl: 'https://www.kff.org/affordable-care-act/summary-of-the-affordable-care-act/',
  },
  {
    label: 'COVID-19 pandemic', year: 2020, kind: 'shock', slug: 'covid',
    description: 'A public-health emergency that disrupted work, health care, and daily life across the country.',
    sourceUrl: 'https://www.cdc.gov/museum/timeline/covid19.html',
  },
  {
    label: 'Dobbs decision', year: 2022, kind: 'policy', slug: 'dobbs',
    description: 'The Supreme Court overturned Roe v. Wade, ending the federal constitutional protection for abortion recognized under that ruling.',
    sourceUrl: 'https://www.law.cornell.edu/supremecourt/text/19-1392',
  },
]

const WIDTH = 650
const HEIGHT = 358
const L = 62
const R = 20
const T = 20
const B = 48
const PLOT_W = WIDTH - L - R
const PLOT_H = HEIGHT - T - B
const MIN_YEAR = 1976
const MAX_YEAR = 2024
export const NATIONAL_TREND_PERIOD = `${MIN_YEAR}–${MAX_YEAR}`
const X_TICKS = [1976, 1985, 1995, 2005, 2015, 2024]
const Y_TICKS = [0, 1, 2, 3]
const Y_MAX = 3.5
const x = (year: number) => L + (year - MIN_YEAR) / (MAX_YEAR - MIN_YEAR) * PLOT_W
const y = (rate: number) => T + (Y_MAX - rate) / Y_MAX * PLOT_H

function parseRates(csv: string): YearRow[] {
  const lines = csv.trim().replace(/\r/g, '').split('\n')
  if (lines.shift()?.trim() !== 'year,victim_records,female_population,rate_per_100k') {
    throw new Error('Unexpected national trend data format')
  }
  const result = lines.map(line => {
    const [rawYear, rawN, rawPop, rawRate] = line.split(',')
    return {
      year: Number(rawYear), victimRecords: Number(rawN),
      femalePopulation: Number(rawPop), rate: Number(rawRate),
    }
  })
  if (result.length !== 49 || result.some((r, index) =>
    r.year !== MIN_YEAR + index || !Number.isInteger(r.victimRecords) ||
    !Number.isFinite(r.rate) || r.rate < 0 || r.rate > Y_MAX ||
    !Number.isFinite(r.femalePopulation) || r.femalePopulation <= 0
  )) {
    throw new Error('Incomplete or invalid national trend data')
  }
  return result
}

export default function NationalTrendSection() {
  const [rows, setRows] = useState<YearRow[]>([])
  const [error, setError] = useState('')
  const [activeYear, setActiveYear] = useState<number | null>(null)

  useEffect(() => {
    const abort = new AbortController()
    fetch('/data/national_recorded_female_homicide_rates_1976_2024.csv', {
      signal: abort.signal,
    })
      .then(async response => {
        if (!response.ok) throw new Error('Could not load annual rate data')
        return parseRates(await response.text())
      })
      .then(setRows)
      .catch(err => {
        if (!abort.signal.aborted) setError(err instanceof Error ? err.message : 'Unknown error')
      })
    return () => abort.abort()
  }, [])

  const linePath = useMemo(() => rows.map((row, i) =>
    `${i ? 'L' : 'M'} ${x(row.year).toFixed(2)} ${y(row.rate).toFixed(2)}`
  ).join(' '), [rows])
  const selected = rows.find(row => row.year === activeYear) ?? rows.at(-1)

  return (
    <section className="national-trend-section" aria-labelledby="national-trend-title">
      <h4 id="national-trend-title">National Female Homicide Rate Over Time</h4>
      {error ? <p role="alert" className="nt-error">Chart unavailable: {error}.</p> : null}
      {!error && rows.length === 0 ? <p className="nt-loading">Loading annual rates…</p> : null}
      <div className="nt-chart-layout">
        {rows.length > 0 && (
          <div className="nt-series">
            <p className="nt-scroll-cue">Scroll the chart to see all years.</p>
            <div className="nt-plot-wrap" tabIndex={0} role="region" aria-label="Annual rate chart" data-tooltip-boundary="">
              <svg className="nt-plot" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                role="group" aria-label="U.S. female homicide records with a documented male offender, annual rates from 1976 through 2024">
                <rect x={L} y={T} width={PLOT_W} height={PLOT_H} fill="transparent" />
                {Y_TICKS.map(tick => (
                  <g key={tick}>
                    <line x1={L} x2={WIDTH - R} y1={y(tick)} y2={y(tick)} className="nt-grid" />
                    <text x={L - 10} y={y(tick) + 4} className="nt-y-tick">{tick}</text>
                  </g>
                ))}
                {EVENTS.filter(event => event.kind === 'shock').map(event => (
                  <rect key={event.slug} x={x(event.year)} y={T}
                    width={x(Math.min(MAX_YEAR, event.year + (event.slug === 'recession' ? 1.5 : 1.8))) - x(event.year)}
                    height={PLOT_H} className={`nt-event-band nt-band-${event.slug}`} data-tooltip={`${event.label}, ${event.year}: date marker only`} />
                ))}
                {EVENTS.filter(event => event.kind === 'policy').map(event => (
                  <line key={event.slug} x1={x(event.year)} x2={x(event.year)}
                    y1={T} y2={T + PLOT_H} className={`nt-event-line nt-line-${event.slug}`} data-tooltip={`${event.label}, ${event.year}: date marker only`} />
                ))}
                <line x1={L} x2={WIDTH - R} y1={T + PLOT_H} y2={T + PLOT_H} className="nt-axis" />
                <line x1={L} x2={L} y1={T} y2={T + PLOT_H} className="nt-axis" />
                {X_TICKS.map(tick => (
                  <text key={tick} x={x(tick)} y={HEIGHT - 27} className="nt-x-tick">{tick}</text>
                ))}
                <text x={(L + WIDTH - R) / 2} y={HEIGHT - 4} className="nt-x-axis-title">Year</text>
                <text x={16} y={(T + HEIGHT - B) / 2} className="nt-y-axis-title"
                  transform={`rotate(-90 16 ${(T + HEIGHT - B) / 2})`}>Victims per 100,000 women</text>
                <path d={linePath} className="nt-trend-line" />
                {rows.map(row => (
                  <g key={row.year}>
                    <circle cx={x(row.year)} cy={y(row.rate)} r="9"
                      className="nt-hit-area" role="button" tabIndex={0}
                      aria-label={`${row.year}: ${row.rate.toFixed(2)} recorded victims per 100,000 women; ${row.victimRecords.toLocaleString()} victim records`}
                      onMouseEnter={() => setActiveYear(row.year)}
                      onFocus={() => setActiveYear(row.year)}
                      onClick={() => setActiveYear(row.year)} data-tooltip={`${row.year}: ${row.rate.toFixed(2)} per 100,000 women`} />
                    <circle cx={x(row.year)} cy={y(row.rate)}
                      r={row.year === selected?.year ? 5.4 : 3.6}
                      className={`nt-point${row.year === selected?.year ? ' nt-point-selected' : ''}`} />
                  </g>
                ))}
              </svg>
            </div>
            {selected && <p className="nt-reading" aria-live="polite">
              <strong>{selected.year}:</strong> {selected.rate.toFixed(2)} per 100,000 women
              <span className="nt-reading-count"> · {selected.victimRecords.toLocaleString()} recorded victims</span>
            </p>}
          </div>
        )}
        <div className="nt-legend" aria-label="Chart legend">
          <span><i className="nt-legend-line" aria-hidden="true" /> Recorded rate</span>
          {EVENTS.map(event => (
            <span key={event.slug}>
              <i className={`nt-legend-marker nt-marker-${event.slug}`} aria-hidden="true" />
              {event.label}, {event.year}
            </span>
          ))}
        </div>
      </div>
      <p className="nt-note">
        Rates are crude and reporting coverage varies. These records are a proxy,
        <strong> not confirmed gender-motivated femicides</strong>.
      </p>
      <details className="dc-info-disclosure nt-event-details">
        <summary>What do the policies and events mean?</summary>
        <ul className="nt-event-explanations">
          {EVENTS.map(event => (
            <li key={event.slug}>
              <span className="nt-event-heading">
                <i className={`nt-legend-marker nt-marker-${event.slug}`} aria-hidden="true" />
                <strong>{event.year} — {event.label}</strong>
              </span>
              <span>{event.description}{' '}
                <a href={event.sourceUrl} target="_blank" rel="noreferrer">Source</a>
              </span>
            </li>
          ))}
        </ul>
        <p className="nt-disclaimer">These dates provide historical context, not evidence that any event caused a rate change.</p>
      </details>
      <details className="dc-info-disclosure nt-data-details">
        <summary>Rate calculation and reporting coverage</summary>
        <p>
          <strong>Data:</strong> SHR-derived homicide records via the Murder Accountability Project,
          using the same aggregate as the website demographics charts. Includes a female victim
          only when an incident has at least one recorded male offender; incidents with only
          unknown or female offender sex are excluded. Records with unknown victim age, race,
          or relationship can still contribute to the national total. Rates = recorded victims
          ÷ annual female population × 100,000, pooled across 50 states and D.C.
        </p>
      </details>
    </section>
  )
}
