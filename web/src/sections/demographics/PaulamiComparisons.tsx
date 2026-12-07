import { useEffect, useMemo, useState, type ReactNode } from 'react'
import './paulami-comparisons.css'
import ChartInfo from './ChartInfo'

type Analysis = 'ip_share' | 'ip_by_age' | 'ip_ages_heatmap' | 'weapons'
type ComparisonRow = {
  geography: string
  analysis: Analysis
  category: string
  series: string
  count: number
  denominator: number
}

type Props = {
  selectedState: string
  selectedLabel: string
  view: 'relationships' | 'weapons'
  showPeriod: boolean
}

export const SUPPLEMENTARY_PERIOD = '1976–2024'
const AGE_GROUPS = ['Under 18', '18–29', '30–39', '40–49', '50–59', '60+']
const WEAPON_ORDER = ['Firearm', 'Blunt object or personal force', 'Sharp object', 'Unknown', 'Fire, poison, drugs, other']
const FMT = new Intl.NumberFormat('en-US')
const pretty = (value: number) => FMT.format(value)
const pct = (numerator: number, denominator: number) => denominator ? (numerator / denominator * 100) : 0

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const interpretations: Record<string, string> = {
    'Intimate-partner homicides by victim sex': 'Within each victim-sex group, this graph shows the share with a first-offender relationship recorded as intimate partner. It does not restrict offender sex; percentages refer to cases with a known relationship.',
    'Intimate-partner homicide victims by age and sex': 'Bars are recorded counts rather than rates per population. Comparing bar heights alone does not show which age or sex group is at greatest per-capita risk.',
    'Female victim age × male intimate-partner age': 'Each heatmap row is a percentage distribution of male first-listed intimate-partner offender ages for female victims in that age group. Comparisons between rows are conditional, not counts.',
    'Weapons recorded in killings of female victims': 'These weapon percentages use the unified SHR master records, restricted to female victims with a male first-listed offender. Main demographics instead include a female victim when any recorded offender was male.'
  }
  return <section className="pdc-panel" aria-label={title}>
    <div className="dc-chart-heading">
      <h4>{title}</h4>
      <ChartInfo title={title} text={<>{description} {interpretations[title]}</>} />
    </div>
    {children}
  </section>
}

function ShareBySex({ rows }: { rows: ComparisonRow[] }) {
  return <Panel
    title="Intimate-partner homicides by victim sex"
    description="Share of recorded homicides with a known first-offender relationship. This does not restrict offender sex."
  >
    <div className="pdc-bar-list">
      {(['Female', 'Male'] as const).map(sex => {
        const row = rows.find(d => d.category === sex)
        const count = row?.count ?? 0
        const total = row?.denominator ?? 0
        const value = pct(count, total)
        return <div key={sex} className="pdc-share-row">
          <span className="pdc-label">{sex} victims</span>
          <div className="pdc-bar-track" role="img" aria-label={`${sex}: ${value.toFixed(1)} percent, ${pretty(count)} of ${pretty(total)} known-relationship records`}>
            <div className={`pdc-bar pdc-bar-${sex.toLowerCase()}`} style={{ width: `${value}%` }} />
          </div>
          <strong className="pdc-number" aria-label={total ? undefined : 'Percentage unavailable'}>{total ? `${value.toFixed(1)}%` : '—'}</strong>
          <span className="pdc-detail">{pretty(count)} of {pretty(total)}</span>
        </div>
      })}
    </div>
    <p className="pdc-caption">Each share uses victims with a known relationship to the first listed offender. All offender sexes are included.</p>
  </Panel>
}

function IntimateByAge({ rows }: { rows: ComparisonRow[] }) {
  const max = Math.max(1, ...rows.map(d => d.count))
  return <Panel
    title="Intimate-partner homicide victims by age and sex"
    description="Recorded victim counts (not population-adjusted rates). Bars compare women and men within each age group on one shared count scale."
  >
    <div className="pdc-sex-key"><span className="pdc-key-female" /> Female victims <span className="pdc-key-male" /> Male victims</div>
    <div className="pdc-age-list">
      {AGE_GROUPS.map(age => <div className="pdc-age-row" key={age}>
        <div className="pdc-age-label">{age}</div>
        <div className="pdc-age-pair">
          {(['Female', 'Male'] as const).map(sex => {
            const v = rows.find(d => d.category === age && d.series === sex)?.count ?? 0
            return <div className="pdc-age-measure" key={sex}>
              <div className="pdc-age-track" role="img" aria-label={`${age} ${sex.toLowerCase()} victims: ${pretty(v)}`}>
                <div className={`pdc-age-fill pdc-bar-${sex.toLowerCase()}`} style={{ width: `${v / max * 100}%` }}/>
              </div>
              <span>{pretty(v)}</span>
            </div>
          })}
        </div>
      </div>)}
    </div>
    <p className="pdc-caption">Recorded victim counts. Unknown ages are excluded.</p>
  </Panel>
}

function AgePairHeatmap({ rows }: { rows: ComparisonRow[] }) {
  const largest = Math.max(1, ...rows.map(d => pct(d.count, d.denominator)))
  return <Panel
    title="Female victim age × male intimate-partner age"
    description="Among female victims linked to a male first-listed intimate partner, each row shows the offender-age distribution. Percentages are unadjusted for population size."
  >
    <div className="pdc-matrix-scroll" tabIndex={0} role="region" aria-label="Victim and offender age chart">
      <div className="pdc-matrix" role="table" aria-label="Percent of recorded male intimate-partner offender ages within each female victim age group">
        <div className="pdc-matrix-header pdc-matrix-top-left" role="columnheader">Victim ↓ / Offender →</div>
        {AGE_GROUPS.map(age => <div role="columnheader" className="pdc-matrix-header" key={age}>{age}</div>)}
        {AGE_GROUPS.map(victimAge => <div className="pdc-matrix-row" role="row" key={victimAge}>
          <div className="pdc-matrix-header pdc-matrix-row-header" role="rowheader">{victimAge}</div>
          {AGE_GROUPS.map(offAge => {
            const row = rows.find(d => d.category === victimAge && d.series === offAge)
            const n = row?.count ?? 0
            const total = row?.denominator ?? 0
            const value = pct(n, total)
            const strength = total ? Math.max(5, Math.round(value / largest * 68)) : 0
            return <div role="cell" className="pdc-matrix-cell" key={offAge}
              data-tooltip={`${victimAge} female victims; ${offAge} male offenders: ${total ? `${value.toFixed(1)}%` : 'percentage unavailable'} (${pretty(n)} of ${pretty(total)} with known ages)`}
              style={{ backgroundColor: `color-mix(in srgb, var(--teal, #248780) ${strength}%, var(--paper, #fffefb))` }}>
              {total ? `${value.toFixed(1)}%` : '—'}
            </div>
          })}
        </div>)}
      </div>
    </div>
    <p className="pdc-caption">Each row shows the share by age of the first listed male intimate partner. Records with unknown ages are excluded. Hover a cell for counts.</p>
  </Panel>
}

function WeaponChart({ rows }: { rows: ComparisonRow[] }) {
  const max = Math.max(1, ...rows.map(d => pct(d.count, d.denominator)))
  return <Panel
    title="Weapons recorded in killings of female victims"
    description="Victims with a male first-listed offender. Weapon categories reproduce the notebook's grouping. Percentages sum to 100% across weapon categories. Bar lengths are scaled to the largest category."
  >
    <p className="pdc-chart-scope">Victims with a man listed as the first offender.</p>
    <div className="pdc-weapon-list">
      {WEAPON_ORDER.map(category => {
        const row = rows.find(d => d.category === category)
        const n = row?.count ?? 0
        const denominator = row?.denominator ?? 0
        const value = pct(n, denominator)
        return <div key={category} className="pdc-weapon-row">
          <span className="pdc-weapon-label">{category}</span>
          <div className="pdc-bar-track" role="img" aria-label={`${category}: ${value.toFixed(1)} percent, ${pretty(n)} victim records`}>
            <div className="pdc-bar pdc-bar-weapon" style={{ width: `${value / max * 100}%` }} />
          </div>
          <strong className="pdc-number" aria-label={denominator ? undefined : 'Percentage unavailable'}>{denominator ? `${value.toFixed(1)}%` : '—'}</strong>
          <span className="pdc-detail">{pretty(n)} victims</span>
        </div>
      })}
    </div>
  </Panel>
}

export default function PaulamiComparisons({ selectedState, selectedLabel, view, showPeriod }: Props) {
  const [data, setData] = useState<ComparisonRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const geography = selectedState === 'US' ? 'US' : selectedState.toUpperCase()

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/demographics_paulami_comparisons_1976_2024.json', { signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json() as Promise<ComparisonRow[]> })
      .then(rows => { if (!controller.signal.aborted) setData(rows) })
      .catch((err: Error) => { if (err.name !== 'AbortError') setError(err.message) })
    return () => controller.abort()
  }, [])

  const rows = useMemo(() => (data ?? []).filter(d => d.geography === geography), [data, geography])
  const byAnalysis = (name: Analysis) => rows.filter(d => d.analysis === name)

  return <section className={`pdc-root pdc-${view}`} aria-label={view === 'weapons' ? 'Methods of killing comparisons' : 'Intimate-partner homicide comparisons'}>
    <div className="dc-chart-heading pdc-heading">
      <p className="pdc-subheading">Supplementary records · {selectedLabel}</p>
      {showPeriod && <span className="dc-period">{SUPPLEMENTARY_PERIOD}</span>}
    </div>
    <p className="pdc-scope">These charts follow the selected area. Age, race, relationship, and comparison filters do not apply. These charts use the first listed offender, while the main demographics include a female victim when at least one recorded offender was male.</p>
    {!data && !error && <p role="status">Loading supplementary comparisons…</p>}
    {error && <p role="alert">Comparison data could not be loaded: {error}</p>}
    {data && !rows.length && <p>No comparison data available for this reporting area.</p>}
    {rows.length > 0 && <div className="pdc-grid">
      {view === 'relationships' ? <>
        <ShareBySex rows={byAnalysis('ip_share')} />
        <IntimateByAge rows={byAnalysis('ip_by_age')} />
        <AgePairHeatmap rows={byAnalysis('ip_ages_heatmap')} />
      </> : <WeaponChart rows={byAnalysis('weapons')} />}
    </div>}
    <details className="dc-info-disclosure pdc-source-disclosure">
      <summary>Source and selection criteria</summary>
      <p>They use the same unified SHR master source as the main demographics, but the selection criteria differ by chart.</p>
      <p>Source: SHR-derived homicide records in our unified victim-level master (1976–2024, 50 states and D.C.). The intimate-partner charts use the first-listed offender relationship, available for victim 1; unknown relationships are excluded from intimate-partner percentages. The weapons chart includes female victims with a male first-listed offender. These chart-specific groups differ from the main demographics definition (at least one recorded male offender). Unknown numeric ages are excluded from age-group charts; SHR reporting completeness varies across states and years.</p>
    </details>
  </section>
}
