import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { tealTint } from '../../shared/theme'
import './paulami-comparisons.css'

type Analysis = 'ip_share' | 'ip_by_age' | 'ip_ages_heatmap' | 'weapons'
type ComparisonRow = {
  geography: string
  analysis: Analysis
  category: string
  series: string
  count: number
  denominator: number
}

type Props = { selectedState: string }

const AGE_GROUPS = ['Under 18', '18–29', '30–39', '40–49', '50–59', '60+']
const WEAPON_ORDER = ['Firearm', 'Blunt object or personal force', 'Sharp object', 'Unknown', 'Fire, poison, drugs, other']
const FMT = new Intl.NumberFormat('en-US')
const pretty = (value: number) => FMT.format(value)
const pct = (numerator: number, denominator: number) => denominator ? (numerator / denominator * 100) : 0

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="pdc-panel" aria-label={title}>
    <h4>{title}</h4>
    <p className="pdc-description">{description}</p>
    {children}
  </section>
}

function ShareBySex({ rows }: { rows: ComparisonRow[] }) {
  return <Panel
    title="Intimate-partner homicides by victim sex"
    description="Share among victims with known first-offender relationships; all offender sexes."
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
          <strong className="pdc-number">{total ? `${value.toFixed(1)}%` : 'N/A'}</strong>
          <span className="pdc-detail">{pretty(count)} of {pretty(total)}</span>
        </div>
      })}
    </div>
    <p className="pdc-caption">Percent of victims with a known first-offender relationship, within each victim-sex group.</p>
  </Panel>
}

function IntimateByAge({ rows }: { rows: ComparisonRow[] }) {
  const max = Math.max(1, ...rows.map(d => d.count))
  return <Panel
    title="Intimate-partner homicide victims by age and sex"
    description="Recorded counts by age and sex; not population-adjusted."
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
                <div className={`pdc-age-fill pdc-bar-${sex.toLowerCase()}`} style={{ width: `${v / max * 100}%` }} />
              </div>
              <span>{pretty(v)}</span>
            </div>
          })}
        </div>
      </div>)}
    </div>
    <p className="pdc-caption">Bar lengths use one shared count scale. Unknown ages are excluded.</p>
  </Panel>
}

function AgePairHeatmap({ rows }: { rows: ComparisonRow[] }) {
  const largest = Math.max(1, ...rows.map(d => pct(d.count, d.denominator)))
  return <Panel
    title="Female victim age × male intimate-partner age"
    description="Offender-age distribution within each female victim age group; first-listed male partner."
  >
    <div className="pdc-matrix-scroll">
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
              title={`${victimAge} female victims; ${offAge} male offenders: ${total ? `${value.toFixed(1)}%` : 'N/A'} (${pretty(n)} of ${pretty(total)} with known ages)`}
              style={{ backgroundColor: total ? tealTint(strength) : 'var(--no-data)' }}>
              {total ? `${value.toFixed(1)}%` : '—'}
            </div>
          })}
        </div>)}
      </div>
    </div>
    <p className="pdc-caption">Row percentages; hover a cell for counts. Not population-adjusted. Excludes records with unknown ages.</p>
  </Panel>
}

function WeaponChart({ rows }: { rows: ComparisonRow[] }) {
  const max = Math.max(1, ...rows.map(d => pct(d.count, d.denominator)))
  return <Panel
    title="Weapons recorded in killings of female victims"
    description="Female victims with a male first-listed offender; grouped weapon categories."
  >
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
          <strong className="pdc-number">{denominator ? `${value.toFixed(1)}%` : 'N/A'}</strong>
          <span className="pdc-detail">n={pretty(n)}</span>
        </div>
      })}
    </div>
    <p className="pdc-caption">Percentages sum to 100% across weapon categories. Bar lengths are scaled to the largest category.</p>
  </Panel>
}

export default function PaulamiComparisons({ selectedState }: Props) {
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

  return <section className="pdc-root" aria-labelledby="pdc-title">
    <div className="pdc-heading">
      <h3 id="pdc-title">Additional homicide comparisons</h3>
      <p className="pdc-subheading">1976–2024 · {geography === 'US' ? 'U.S. pooled (50 states + D.C.)' : `${geography} records`}</p>
      <p className="pdc-subheading">Follows the map selection · Uses chart-specific offender criteria</p>
      <details className="pdc-info-disclosure">
        <summary>How these comparisons differ from the main charts</summary>
        <p>These charts follow the map selection. The age, race, and relationship filters above
          do not apply to this separate analysis. Counts and proportions use the first-listed
          offender; not all analyses require a male offender.</p>
        <p className="pdc-description">
          Age groups in these comparisons are broader than those used
          in the main demographics charts. They are intended for
          comparisons between victim and offender characteristics
          and should not be compared directly with the narrower
          age categories above.
        </p>
      </details>
    </div>
    {!data && !error && <p role="status">Loading additional homicide comparisons…</p>}
    {error && <p role="alert">Comparison data could not be loaded: {error}</p>}
    {data && !rows.length && <p>No comparison data available for this reporting area.</p>}
    {rows.length > 0 && <div className="pdc-grid">
      <div className="pdc-share-wide">
        <ShareBySex rows={byAnalysis('ip_share')} />
      </div>
      <IntimateByAge rows={byAnalysis('ip_by_age')} />
      <AgePairHeatmap rows={byAnalysis('ip_ages_heatmap')} />
      <WeaponChart rows={byAnalysis('weapons')} />
    </div>}
    <details className="pdc-info-disclosure pdc-source-disclosure">
      <summary>Data source and limitations</summary>
      <p>Data source: FBI Supplementary Homicide Reports (SHR), 1976–2024, processed from our
        unified victim-level dataset. Visualizations use chart-specific criteria, so totals may
        differ from the main demographics charts. Offender-specific analyses use the first-listed
        offender; records with unknown victim–offender relationships are excluded from
        intimate-partner percentages. Reporting completeness varies by state and year.</p>
    </details>
  </section>
}
