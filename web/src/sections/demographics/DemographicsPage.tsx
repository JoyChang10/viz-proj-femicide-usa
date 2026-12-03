import { useEffect, useMemo, useState } from 'react'
import { tealTint } from '../../shared/theme'
import './demographics.css'
import PaulamiComparisons from './PaulamiComparisons'

type DemographicRow = {
  state: string
  stateAbbr: string
  year: number
  ageGroup: string
  raceGroup: string
  relationshipGroup: string
  count: number
}

type DemographicsProps = {
  selectedState: string
}

type ChartRow = {
  label: string
  count: number
  percent: number
}

type RateRecord = {
  period: string
  geography: string
  dimension: 'age' | 'race' | 'age_race'
  ageGroup: string
  raceGroup: string
  victimRecords: number
  femalePersonYears: number
  rate: number | null
}

type RateDimension = 'age' | 'race'

// The published SEER denominators combine Asian and Pacific Islander.
// Selecting just one constituent group cannot yield a matching rate.
const combinedAsianGroups = ['Asian', 'Native Hawaiian / Pacific Islander']

function rateRaceForVictim(race: string) {
  return combinedAsianGroups.includes(race) ? 'Asian / Pacific Islander' : race
}

function buildFilteredRateRecords(
  geo: string,
  selectedRows: DemographicRow[],
  reference: RateRecord[],
  ageFilter: string[],
  raceFilter: string[]
): RateRecord[] {
  const ageNarrowed = ageFilter.length !== ageGroups.length
  const raceNarrowed = raceFilter.length !== raceGroups.length
  const partialAsianSelection = raceFilter.includes(combinedAsianGroups[0]) !==
    raceFilter.includes(combinedAsianGroups[1])
  const availableRaces = RATE_RACES.filter(race => race === 'Asian / Pacific Islander'
    ? combinedAsianGroups.every(group => raceFilter.includes(group))
    : raceFilter.includes(race))

  const denominatorIndex = new Map(reference
    .filter(r => r.geography === geo)
    .map(r => [`${r.period}|${r.dimension}|${r.ageGroup}|${r.raceGroup}`, r.femalePersonYears]))
  const denominator = (period: string, dimension: RateRecord['dimension'], age: string, race: string) =>
    denominatorIndex.get(`${period}|${dimension}|${age}|${race}`) ?? 0

  const filtered1990 = selectedRows.filter(row => row.year >= 1990)
  const records: RateRecord[] = []

  function addRecord(
    period: string, dimension: RateRecord['dimension'], age: string,
    race: string, count: number, personYears: number, compatible = true
  ) {
    records.push({
      period, geography: geo, dimension, ageGroup: age, raceGroup: race,
      victimRecords: count, femalePersonYears: personYears,
      rate: compatible && personYears > 0 ? count * 100000 / personYears : null
    })
  }

  // Age rates use the longer series unless race restrictions require 1990+.
  // A partial Asian/PI selection is marked unavailable rather than silently
  // dividing one subgroup's cases by the combined group's population.
  const agePeriod = raceNarrowed ? '1990–2024' : '1976–2024'
  const ageCases = raceNarrowed ? filtered1990 : selectedRows
  for (const age of RATE_AGES) {
    const count = ageCases.filter(row => row.ageGroup === age &&
      (!raceNarrowed || row.raceGroup !== 'Unknown')).reduce((sum, row) => sum + row.count, 0)
    const years = raceNarrowed
      ? availableRaces.reduce((sum, race) => sum + denominator('1990–2024', 'age_race', age, race), 0)
      : denominator('1976–2024', 'age', age, '')
    addRecord(agePeriod, 'age', age, '', count, years, !partialAsianSelection)
  }

  for (const race of RATE_RACES) {
    const count = filtered1990.filter(row => rateRaceForVictim(row.raceGroup) === race &&
      (!ageNarrowed || row.ageGroup !== 'Unknown')).reduce((sum, row) => sum + row.count, 0)
    const years = ageNarrowed
      ? RATE_AGES.filter(age => ageFilter.includes(age)).reduce((sum, age) =>
          sum + denominator('1990–2024', 'age_race', age, race), 0)
      : denominator('1990–2024', 'race', '', race)
    const compatible = race !== 'Asian / Pacific Islander' || !partialAsianSelection
    addRecord('1990–2024', 'race', '', race, count, years, compatible)
  }

  for (const age of RATE_AGES) {
    for (const race of RATE_RACES) {
      const count = filtered1990.filter(row => row.ageGroup === age &&
        rateRaceForVictim(row.raceGroup) === race).reduce((sum, row) => sum + row.count, 0)
      const years = denominator('1990–2024', 'age_race', age, race)
      const compatible = race !== 'Asian / Pacific Islander' || !partialAsianSelection
      addRecord('1990–2024', 'age_race', age, race, count, years, compatible)
    }
  }
  return records
}

const RATE_RACES = [
  'White', 'Black', 'American Indian / Alaska Native',
  'Asian / Pacific Islander'
]

const RATE_AGES = [
  'Under 1', '1–14', '15–24', '25–34', '35–44',
  '45–54', '55–64', '65–74', '75+'
]

type CategoryField = 'ageGroup' | 'raceGroup' | 'relationshipGroup'
type Source = 'selected' | 'comparison'
type BarSelection = { label: string; source: Source } | null

const SELECTED_COLOR = 'var(--teal)'
const COMPARISON_COLOR = 'var(--gold)'
const SELECTED_HOVER_COLOR = 'var(--teal-active)'
const COMPARISON_HOVER_COLOR = 'var(--gold-active)'

const ageGroups = [
  'Under 1', '1–14', '15–24', '25–34', '35–44',
  '45–54', '55–64', '65–74', '75+', 'Unknown'
]

const raceGroups = [
  'White',
  'Black',
  'American Indian / Alaska Native',
  'Asian',
  'Native Hawaiian / Pacific Islander',
  'Unknown'
]

const relationshipGroups = [
  'Intimate partner',
  'Family',
  'Other known',
  'Stranger',
  'Multiple groups',
  'Unknown',
  'Unavailable'
]

// Use the 50 states plus D.C. for the pooled U.S. comparison.
// Territories and records without a state are excluded from the pool.
const usStateCodes = new Set(
  (
    'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD ' +
    'MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD ' +
    'TN TX UT VT VA WA WV WI WY'
  ).split(' ')
)

function displayStateName(name: string) {
  return name.replace(/\b\w/g, letter => letter.toUpperCase())
}

function calculateDistribution(
  rows: DemographicRow[],
  field: CategoryField,
  groups: string[]
): ChartRow[] {
  const counts = new Map<string, number>(
    groups.map(group => [group, 0])
  )

  for (const row of rows) {
    const category = row[field]
    if (counts.has(category)) {
      counts.set(category, (counts.get(category) ?? 0) + row.count)
    }
  }

  const total = rows.reduce((sum, row) => sum + row.count, 0)

  return groups.map(label => ({
    label,
    count: counts.get(label) ?? 0,
    percent: total > 0 ? ((counts.get(label) ?? 0) / total) * 100 : 0
  }))
}

// Cross-filtering: a chart retains all of its own categories so the
// percentage scale never collapses to 100% merely because that category
// was selected. Other demographic filters still define its context.
function calculateFacetedDistribution(
  rows: DemographicRow[],
  field: CategoryField,
  groups: string[],
  ages: string[],
  races: string[],
  relationships: string[]
): ChartRow[] {
  return calculateDistribution(rows.filter(row =>
    (field === 'ageGroup' || ages.includes(row.ageGroup)) &&
    (field === 'raceGroup' || races.includes(row.raceGroup)) &&
    (field === 'relationshipGroup' || relationships.includes(row.relationshipGroup))
  ), field, groups)
}

// The same bar works as a 24px solo bar or as one of two 12px bars.
function CategoryBar({
  label,
  row,
  sourceName,
  source,
  maxPercent,
  comparing,
  isSelected,
  onClick
}: {
  label: string
  row: ChartRow
  sourceName: string
  source: Source
  maxPercent: number
  comparing: boolean
  isSelected: boolean
  onClick: () => void
}) {
  const percent = Math.max(0, Math.min(100, (row.percent / maxPercent) * 100))

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSelected}
      aria-label={
        `${sourceName}, ${label}: ${row.count.toLocaleString()} victims, ` +
        `${row.percent.toFixed(2)} percent`
      }
      title={`${sourceName}: ${row.count.toLocaleString()} victims`}
      style={{
        display: 'block',
        width: '100%',
        height: comparing ? '10px' : '20px',
        padding: 0,
        margin: 0,
        backgroundColor: 'var(--teal-wash)',
        border: 'none',
        borderRadius: 0,
        cursor: 'pointer',
        textAlign: 'left'
      }}
    >
      <div style={{
        width: `${percent}%`,
        height: '100%',
        backgroundColor: source === 'selected'
          ? (isSelected ? SELECTED_HOVER_COLOR : SELECTED_COLOR)
          : (isSelected ? COMPARISON_HOVER_COLOR : COMPARISON_COLOR)
      }} />
    </button>
  )
}

// One reusable component for all three demographic bar charts.
function DistributionChart({
  title,
  periodLabel,
  selectedState,
  selectedRows,
  visibleLabels,
  comparisonName,
  comparisonRows,
  selection,
  onToggle,
  note,
  labelKind
}: {
  title: string
  periodLabel: string
  selectedState: string
  selectedRows: ChartRow[]
  visibleLabels: string[]
  comparisonName?: string
  comparisonRows?: ChartRow[]
  selection: BarSelection
  onToggle: (label: string, source: Source) => void
  note?: string
  labelKind: 'age' | 'race' | 'relationship'
}) {
  // Show only chosen categories, but keep all categories in the denominator and scale.
  // This prevents selecting one race from misleadingly making its share 100%.
  const displayedRows = selectedRows.filter(row => visibleLabels.includes(row.label))
  const comparing = Boolean(comparisonRows && comparisonName)
  const maxPercent = Math.max(
    1,
    ...selectedRows.map(row => row.percent),
    ...(comparisonRows ?? []).map(row => row.percent)
  )
  const comparisonByLabel = new Map(
    (comparisonRows ?? []).map(row => [row.label, row])
  )
  const chosenRows = selection?.source === 'comparison'
    ? comparisonRows
    : selectedRows
  const chosenRow = chosenRows?.find(row => row.label === selection?.label)
  const chosenName = selection?.source === 'comparison'
    ? comparisonName
    : selectedState

  return (
    <section className="dc-panel dc-distribution-panel">
      <h3>{title}</h3>
      <p className="dc-subtitle">SHR {periodLabel} · Percent of victims matching the other filters</p>
      <div className="dc-bar-list">
        {displayedRows.map(row => {
          const other = comparisonByLabel.get(row.label)
          const isSelected = (source: Source) =>
            selection?.label === row.label && selection.source === source

          return (
            <div key={row.label} className={`dc-bar-row dc-bar-row-${labelKind}`}>
              <span className="dc-bar-label" style={{
                fontSize: '12px',
                lineHeight: 1.2,
                color: row.label === 'Unknown' || row.label === 'Unavailable'
                  ? 'var(--muted-ink)'
                  : 'var(--near-black)'
              }}>
                {labelKind === 'race' && row.label === 'American Indian / Alaska Native'
                  ? <>American Indian /<br />Alaska Native</>
                  : labelKind === 'race' && row.label === 'Native Hawaiian / Pacific Islander'
                    ? <>Native Hawaiian /<br />Pacific Islander</>
                    : row.label}
              </span>

              {/* The 20px slot contains one bar or two 10px comparison bars. */}
              <div style={{ height: '20px', display: 'flex', flexDirection: 'column' }}>
                <CategoryBar
                  label={row.label}
                  row={row}
                  sourceName={selectedState}
                  source="selected"
                  maxPercent={maxPercent}
                  comparing={comparing}
                  isSelected={isSelected('selected')}
                  onClick={() => onToggle(row.label, 'selected')}
                />
                {comparing && other && comparisonName && (
                  <CategoryBar
                    label={row.label}
                    row={other}
                    sourceName={comparisonName}
                    source="comparison"
                    maxPercent={maxPercent}
                    comparing={true}
                    isSelected={isSelected('comparison')}
                    onClick={() => onToggle(row.label, 'comparison')}
                  />
                )}
              </div>

              <div style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                height: '20px',
                fontSize: comparing ? '10px' : '11px',
                fontWeight: 600,
                textAlign: 'right',
                lineHeight: comparing ? '10px' : '20px',
                fontVariantNumeric: 'tabular-nums'
              }}>
                <span>{row.percent.toFixed(2)}%</span>
                {comparing && other && <span>{other.percent.toFixed(2)}%</span>}
              </div>
            </div>
          )
        })}
      </div>

      {selection && chosenRow && chosenName && (
        <p className="dc-selected-count">
          <strong>{chosenName} — {chosenRow.label}:</strong>{' '}
          {chosenRow.count.toLocaleString()} victims ({chosenRow.percent.toFixed(2)}%)
        </p>
      )}

      {note && (
        <details className="dc-panel-details">
          <summary>About the relationship categories</summary>
          <p>{note}</p>
        </details>
      )}
    </section>
  )
}

// Paired comparison dots show crude recorded victim rates per 100,000
// women per year. Filtered numerators use matching population exposures.
function RateDotPlot({
  title,
  note,
  periodLabel,
  dimension,
  selectedName,
  selectedCode,
  comparisonName,
  comparisonCode,
  rateRows,
  visibleCategories
}: {
  title: string
  note: string
  periodLabel: string
  dimension: RateDimension
  selectedName: string
  selectedCode: string
  comparisonName?: string
  comparisonCode?: string
  rateRows: RateRecord[]
  visibleCategories: string[]
}) {
  const categories = visibleCategories
  const hasComparison = Boolean(comparisonCode && comparisonName && comparisonCode !== selectedCode)
  const relevant = rateRows.filter(row =>
    row.dimension === dimension && row.period === periodLabel &&
    (row.geography === selectedCode || (hasComparison && row.geography === comparisonCode))
  )
  const getRecord = (geo: string, label: string) => relevant.find(row =>
    row.geography === geo &&
    (dimension === 'age' ? row.ageGroup : row.raceGroup) === label
  )
  const pairs = categories.map(label => ({
    label,
    selected: getRecord(selectedCode, label),
    comparison: hasComparison && comparisonCode ? getRecord(comparisonCode, label) : undefined
  }))
  const maxRate = Math.max(1, ...pairs.flatMap(pair => [
    pair.selected?.rate ?? 0,
    pair.comparison?.rate ?? 0
  ]))
  const axisMax = Math.ceil(maxRate * 1.12 * 2) / 2
  const percentX = (value: number) => Math.max(0, Math.min(100, value / axisMax * 100))
  const format = (row: RateRecord | undefined) => {
    if (!row || row.rate === null) return 'N/A'
    return `${row.rate.toFixed(2)}${row.victimRecords < 10 ? '*' : ''}`
  }
  // Placing labels to the left of points near the right edge avoids clipping.
  const valuePosition = (value: number) => {
    const pct = percentX(value)
    return pct > 79
      ? { left: `calc(${pct}% - 9px)`, transform: 'translateX(-100%)' }
      : { left: `calc(${pct}% + 9px)` }
  }

  return (
    <section className={`dc-panel dc-rate-panel dc-rate-panel-${dimension}`}>
      <h3>{title}</h3>
      <p className="dc-subtitle">
        {periodLabel} · Recorded female homicide victims per 100,000 women per year
      </p>
      <p className="dc-rate-note">{note}</p>
      <div className="dc-dot-legend">
        <span><span className="dc-dot-legend-marker dc-dot-marker-selected" aria-hidden="true" />{selectedName}</span>
        {hasComparison && <span><span className="dc-dot-legend-marker dc-dot-marker-comparison" aria-hidden="true" />{comparisonName}</span>}
      </div>

      <div className="dc-dot-axis">
        <span aria-hidden="true" />
        <div><span>0</span><span>{(axisMax / 2).toFixed(1)}</span><span>{axisMax.toFixed(1)}</span></div>
      </div>

      {pairs.length === 0 && <p className="dc-no-results">No rate categories with available population denominators are selected.</p>}
      <div className="dc-dot-rows">
        {pairs.map(pair => {
          const a = pair.selected?.rate
          const b = pair.comparison?.rate
          const validA = a !== null && a !== undefined
          const validB = b !== null && b !== undefined
          const xA = validA ? percentX(a) : 0
          const xB = validB ? percentX(b) : 0
          const trackLabel = `${pair.label}: ${selectedName} ${format(pair.selected)}` +
            (hasComparison ? `, ${comparisonName} ${format(pair.comparison)}` : '') +
            ' per 100,000 women per year'

          return (
            <div className="dc-dot-row" key={pair.label}>
              <span className="dc-dot-category">{pair.label}</span>
              <div className={`dc-dot-track ${hasComparison ? 'dc-dot-track-comparison' : ''}`}
                role="img" aria-label={trackLabel}>
                <div className="dc-dot-baseline" aria-hidden="true" />
                {hasComparison && validA && validB && (
                  <div className="dc-dot-connector" aria-hidden="true"
                    style={{left: `${Math.min(xA,xB)}%`, width: `${Math.abs(xA-xB)}%`}} />
                )}
                {hasComparison && validB && (
                  <>
                    <span className="dc-dot-point dc-dot-point-comparison"
                      aria-hidden="true" style={{left: `${xB}%`}}
                      title={`${comparisonName}: ${format(pair.comparison)}`} />
                    <span className="dc-dot-value dc-dot-value-comparison"
                      aria-hidden="true" style={valuePosition(b)}>{format(pair.comparison)}</span>
                  </>
                )}
                {validA && (
                  <>
                    <span className="dc-dot-point dc-dot-point-selected"
                      aria-hidden="true" style={{left: `${xA}%`}}
                      title={`${selectedName}: ${format(pair.selected)}`} />
                    <span className="dc-dot-value dc-dot-value-selected"
                      aria-hidden="true" style={valuePosition(a)}>{format(pair.selected)}</span>
                  </>
                )}
                {!validA && !validB && <span className="dc-dot-no-rate">N/A</span>}
              </div>
            </div>
          )
        })}
      </div>

      <p className="dc-rate-key">Rates per 100,000 women per year · * fewer than 10 victim records</p>
      <details className="dc-panel-details">
        <summary>How these rates are calculated</summary>
        <p>Rates = recorded victims ÷ summed annual female population person-years × 100,000.
          Categories with no matching population denominator cannot be assigned a rate.
          These are crude, not age-standardized, rates; incomplete SHR reporting may cause underestimation.</p>
      </details>
    </section>
  )
}


// Age × race heatmap for the selected state.
// We display rates for every cell with a population denominator, and mark
// estimates based on fewer than 10 victims with a subtle corner marker.
// Transposed layout (ages as rows, four races as columns) fits the chart width.
function AgeRaceHeatmap({
  selectedName,
  selectedCode,
  rateRows,
  visibleAges,
  visibleRaces
}: {
  selectedName: string
  selectedCode: string
  rateRows: RateRecord[]
  visibleAges: string[]
  visibleRaces: string[]
}) {
  const [activeCell, setActiveCell] = useState<string | null>(null)

  const data = rateRows.filter(row =>
    row.period === '1990–2024' &&
    row.geography === selectedCode &&
    row.dimension === 'age_race'
  )

  const lookUp = new Map(
    data.map(row => [`${row.raceGroup}|${row.ageGroup}`, row])
  )

  // Base the color scale on cells with 10+ recorded victims so that a
  // single very small-count rate does not determine the entire palette.
  const stableRates = data.filter(row =>
    row.rate !== null && row.victimRecords >= 10
  ).map(row => row.rate as number).sort((a, b) => a - b)

  const colorMax = stableRates.length
    ? Math.max(1, stableRates[Math.floor(stableRates.length * 0.9)])
    : 1
  const rateColorAt = (ratio: number) => tealTint(Math.round(15 + ratio * 75))

  const raceShortLabels: Record<string, string> = {
    'White': 'White',
    'Black': 'Black',
    'American Indian / Alaska Native': 'AI/AN',
    'Asian / Pacific Islander': 'Asian/PI'
  }

  return (
    <section className="dc-panel dc-heatmap-panel">
      <h3>Age × Race Heatmap — {selectedName}</h3>
      <p style={{ color: 'var(--muted-ink)', fontSize: '13px' }}>
        SHR 1990–2024 · Recorded victims per 100,000 women per year
      </p>
      <p className="dc-chart-cue">Darker teal means a higher rate · Select a cell for details.</p>

      {(visibleAges.length === 0 || visibleRaces.length === 0) && (
        <p className="dc-no-results">No age and race categories with population estimates are selected.</p>
      )}
      <table style={{
        borderCollapse: 'separate', borderSpacing: '3px',
        width: '100%', tableLayout: 'fixed', marginTop: '9px'
      }}>
        <thead>
          <tr>
            <th scope="col" style={{
              textAlign: 'left', width: '75px',
              fontSize: '12px', padding: '5px 3px'
            }}>Age</th>
            {visibleRaces.map(race => (
              <th key={race} scope="col" title={race} style={{
                fontSize: '12px', padding: '5px 2px',
                overflowWrap: 'anywhere'
              }}>
                {raceShortLabels[race]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleAges.map(age => (
            <tr key={age}>
              <th scope="row" style={{
                textAlign: 'left', fontSize: '12px',
                padding: '7px 3px', fontWeight: 600
              }}>{age}</th>
              {visibleRaces.map((race, columnIndex) => {
                const cellKey = `${race}|${age}`
                const row = lookUp.get(cellKey)
                const valid = row?.rate !== null && row?.rate !== undefined
                const lowCount = valid && row.victimRecords < 10
                const ratio = valid ? Math.min(1, row.rate! / colorMax) : 0
                const bg = valid ? rateColorAt(ratio) : 'var(--no-data)'
                const count = row?.victimRecords ?? 0
                const description =
                  `${race}, ${age}: ${count.toLocaleString()} recorded victims; ` +
                  `${(row?.femalePersonYears ?? 0).toLocaleString()} female population person-years; ` +
                  (valid
                    ? `${row.rate!.toFixed(2)} per 100,000 women per year` +
                      (lowCount ? '; small count, interpret cautiously' : '')
                    : 'rate unavailable for the selected demographic filters')

                return (
                  <td
                    key={race}
                    tabIndex={0}
                    aria-label={description}
                    onMouseEnter={() => setActiveCell(cellKey)}
                    onMouseLeave={() => setActiveCell(current =>
                      current === cellKey ? null : current
                    )}
                    onFocus={() => setActiveCell(cellKey)}
                    onBlur={() => setActiveCell(current =>
                      current === cellKey ? null : current
                    )}
                    onClick={() => setActiveCell(cellKey)}
                    style={{
                      position: 'relative',
                      backgroundColor: bg,
                      color: 'var(--near-black)',
                      textAlign: 'center', fontSize: '12px',
                      padding: '6px 1px',
                      borderRadius: '3px',
                      cursor: 'help',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {valid ? row.rate!.toFixed(2) : '—'}

                    {/* A tiny corner marker denotes fewer than 10 victims. */}
                    {lowCount && (
                      <span aria-hidden="true" style={{
                        position: 'absolute', top: '4px', right: '4px',
                        width: '6px', height: '6px', borderRadius: '50%',
                        backgroundColor: 'var(--near-black)'
                      }} />
                    )}

                    {/* Positioned toward the table interior to avoid scrolling. */}
                    {activeCell === cellKey && (
                      <div role="tooltip" aria-hidden="true" style={{
                        position: 'absolute', bottom: 'calc(100% + 5px)',
                        ...(columnIndex < 2 ? { left: 0 } : { right: 0 }),
                        zIndex: 20,
                        width: '216px', maxWidth: '74vw',
                        padding: '9px 11px', boxSizing: 'border-box',
                        border: '1px solid var(--rule)', borderRadius: '6px',
                        backgroundColor: 'var(--paper)', color: 'var(--near-black)',
                        boxShadow: '0 3px 10px var(--shadow)',
                        textAlign: 'left', fontSize: '12px',
                        lineHeight: 1.45, whiteSpace: 'normal',
                        pointerEvents: 'none'
                      }}>
                        <strong style={{ display: 'block', marginBottom: '4px' }}>
                          {raceShortLabels[race]} · {age}
                        </strong>
                        <div>
                          Rate: <strong>
                            {valid ? row.rate!.toFixed(2) : 'N/A'}
                          </strong>
                          {valid && ' / 100k/year'}
                        </div>
                        <div>Victims: <strong>{count.toLocaleString()}</strong></div>
                        <div>
                          Population person-years:{' '}
                          <strong>{(row?.femalePersonYears ?? 0).toLocaleString()}</strong>
                        </div>
                        {lowCount && (
                          <div style={{ color: 'var(--gold-ink)', marginTop: '4px' }}>
                            Small count — interpret cautiously
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{
        display: 'flex', alignItems: 'center', gap: '10px',
        flexWrap: 'wrap', marginTop: '12px',
        fontSize: '12px', color: 'var(--muted-ink)'
      }}>
        <span>Lower</span>
        <div aria-hidden="true" style={{
          height: '12px', width: '140px',
          background: `linear-gradient(to right in srgb, ${rateColorAt(0)}, ${rateColorAt(1)})`
        }} />
        <span>Higher (color saturates at {colorMax.toFixed(2)})</span>
      </div>
      <p className="dc-rate-key">Small corner dot = fewer than 10 records · — = rate unavailable.</p>
      <details className="dc-panel-details">
        <summary>Heatmap scale and limitations</summary>
        <p>Rates respond to the selected filters. AI/AN means American Indian / Alaska Native;
          Asian/PI means Asian / Pacific Islander. The color scale saturates at the 90th percentile
          of rates from cells with at least 10 victims; numerical values are not capped.
          These rates are not adjusted for SHR reporting gaps.</p>
      </details>
    </section>
  )
}

// A compact, accessible multiselect. All groups are included by default.
// "Only" makes it quick to choose one category without clearing nine checkboxes.
function FacetFilter({
  title, groups, selected, onChange
}: {
  title: string
  groups: string[]
  selected: string[]
  onChange: (groups: string[]) => void
}) {
  const allSelected = selected.length === groups.length
  const summary = allSelected
    ? `All ${title.toLowerCase()}s`
    : selected.length === 0
      ? 'None selected'
      : selected.length === 1
        ? selected[0]
        : `${selected.length} of ${groups.length} selected`

  const toggle = (group: string) => {
    onChange(selected.includes(group)
      ? selected.filter(item => item !== group)
      : groups.filter(item => selected.includes(item) || item === group))
  }

  return (
    <details className="dc-filter" data-filtered={selected.length !== groups.length}>
      <summary><span className="dc-filter-title">{title}</span><span className="dc-filter-summary">{summary}</span></summary>
      <div className="dc-filter-options">
        <button type="button" className="dc-filter-all" onClick={() => onChange([...groups])}>Select all</button>
        {groups.map(group => (
          <div className="dc-filter-option" key={group}>
            <label>
              <input type="checkbox" checked={selected.includes(group)} onChange={() => toggle(group)} />
              <span>{group}</span>
            </label>
            <button type="button" className="dc-filter-only"
              aria-label={`Show only ${group.toLowerCase()} for ${title.toLowerCase()}`}
              onClick={() => onChange([group])}>Only</button>
          </div>
        ))}
      </div>
    </details>
  )
}

export default function DemographicsPage({
  selectedState
}: DemographicsProps) {
  const [data, setData] = useState<DemographicRow[]>([])
  const [compareTo, setCompareTo] = useState('none')
  const [ageFilter, setAgeFilter] = useState<string[]>([...ageGroups])
  const [raceFilter, setRaceFilter] = useState<string[]>([...raceGroups])
  const [relationshipFilter, setRelationshipFilter] = useState<string[]>([...relationshipGroups])
  const [selectedAge, setSelectedAge] = useState<BarSelection>(null)
  const [selectedRace, setSelectedRace] = useState<BarSelection>(null)
  const [selectedRelationship, setSelectedRelationship] = useState<BarSelection>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rateData, setRateData] = useState<RateRecord[]>([])
  const [ratesLoading, setRatesLoading] = useState(true)
  const [ratesError, setRatesError] = useState('')

  // Fetch the existing aggregated CSV, which includes counts by year.
  useEffect(() => {
    let cancelled = false

    async function loadData() {
      try {
        const response = await fetch(
          '/data/demographics_state_year_counts_1976_2024.csv'
        )
        if (!response.ok) throw new Error('Could not load the CSV')

        const text = await response.text()
        const lines = text.trim().split(/\r?\n/)
        const headers = lines[0]
          .replace(/^\uFEFF/, '')
          .split(',')
          .map(header => header.trim())

        function columnIndex(name: string) {
          const index = headers.indexOf(name)
          if (index === -1) throw new Error(`Missing CSV column: ${name}`)
          return index
        }

        const stateIndex = columnIndex('state')
        const abbrIndex = columnIndex('state_abb')
        const yearIndex = columnIndex('year')
        const ageIndex = columnIndex('age_group')
        const raceIndex = columnIndex('race_group')
        const relationshipIndex = columnIndex('relationship_group')
        const countIndex = columnIndex('female_victim_records')

        // The current generated CSV has no comma-containing quoted fields.
        const parsed: DemographicRow[] = lines
          .slice(1)
          .filter(line => line.trim() !== '')
          .map(line => {
            const columns = line.split(',')
            return {
              state: columns[stateIndex].trim(),
              stateAbbr: columns[abbrIndex].trim(),
              year: Number(columns[yearIndex]),
              ageGroup: columns[ageIndex].trim(),
              raceGroup: columns[raceIndex].trim(),
              relationshipGroup: columns[relationshipIndex].trim(),
              count: Number(columns[countIndex])
            }
          })

        if (parsed.some(row =>
          !Number.isInteger(row.year) || !Number.isFinite(row.count)
        )) {
          throw new Error('Invalid year or victim count in CSV')
        }

        if (!cancelled) setData(parsed)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load data')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadData()
    return () => { cancelled = true }
  }, [])

  // Load the small, precomputed SEER-denominator rate dataset separately.
  // Missing rate data will not prevent the existing bar charts from working.
  useEffect(() => {
    let cancelled = false
    async function loadRates() {
      try {
        const response = await fetch('/data/demographics_recorded_rates_1976_2024.csv')
        if (!response.ok) throw new Error('Could not load the rate dataset')
        const lines = (await response.text()).trim().split(/\r?\n/)
        const headers = lines[0].replace(/^\uFEFF/, '').split(',')
        const ix = (key: string) => {
          const index = headers.indexOf(key)
          if (index < 0) throw new Error(`Missing rate column: ${key}`)
          return index
        }
        const idx = {
          period: ix('period'), geo: ix('geography'),
          dim: ix('dimension'), age: ix('age_group'),
          race: ix('race_group'), cases: ix('victim_records'),
          pop: ix('female_person_years'), rate: ix('rate_per_100k')
        }
        const parsed = lines.slice(1).filter(line => line.trim()).map(line => {
          const cols = line.split(',')
          return {
            period: cols[idx.period],
            geography: cols[idx.geo],
            dimension: cols[idx.dim] as RateRecord['dimension'],
            ageGroup: cols[idx.age],
            raceGroup: cols[idx.race],
            victimRecords: Number(cols[idx.cases]),
            femalePersonYears: Number(cols[idx.pop]),
            rate: cols[idx.rate] ? Number(cols[idx.rate]) : null
          }
        })
        if (parsed.some(row => !Number.isFinite(row.victimRecords) ||
          !Number.isFinite(row.femalePersonYears) ||
          (row.rate !== null && !Number.isFinite(row.rate)))) {
          throw new Error('Invalid rate values in the dataset')
        }
        if (!cancelled) setRateData(parsed)
      } catch (err) {
        if (!cancelled) setRatesError(err instanceof Error
          ? err.message : 'Could not load rate data')
      } finally {
        if (!cancelled) setRatesLoading(false)
      }
    }
    loadRates()
    return () => { cancelled = true }
  }, [])

  // Keep count charts and age-rate dots in the same year range. When a
  // race subgroup is selected, matching race×age population estimates
  // are only available for 1990–2024.
  const raceNarrowed = raceFilter.length !== raceGroups.length
  const firstYear = raceNarrowed ? 1990 : 1976
  const periodLabel = `${firstYear}–2024`
  const isNational = selectedState === 'US'

  const periodData = useMemo(() => data.filter(row =>
    row.year >= firstYear && row.year <= 2024
  ), [data, firstYear])

  const selectedStateKey = selectedState.trim().toLowerCase()

  const stateData = useMemo(() => periodData.filter(row =>
    isNational ? usStateCodes.has(row.stateAbbr) : (
      row.state.toLowerCase() === selectedStateKey ||
      row.stateAbbr.toLowerCase() === selectedStateKey
    )
  ), [periodData, selectedStateKey, isNational])

  const selectedLabel = isNational
    ? 'United States (50 states + D.C.)'
    : stateData.length && stateData[0].state
      ? displayStateName(stateData[0].state)
      : selectedState

  const comparisonOptions = useMemo(() => {
    const states = new Map<string, string>()
    for (const row of data) {
      if (usStateCodes.has(row.stateAbbr) && row.state) {
        states.set(row.stateAbbr, displayStateName(row.state))
      }
    }
    const selectedAbbr = data.find(row =>
      row.state.toLowerCase() === selectedStateKey ||
      row.stateAbbr.toLowerCase() === selectedStateKey
    )?.stateAbbr

    return [...states.entries()]
      .filter(([abbr]) => abbr !== selectedAbbr)
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [data, selectedStateKey])

  const comparisonData = useMemo(() => {
    if (compareTo === 'none') return []
    return periodData.filter(row => compareTo === 'us'
      ? usStateCodes.has(row.stateAbbr)
      : row.stateAbbr === compareTo
    )
  }, [periodData, compareTo])

  const comparisonName = compareTo === 'none'
    ? undefined
    : compareTo === 'us'
      ? 'U.S. pooled'
      : comparisonOptions.find(option => option.value === compareTo)?.label ?? compareTo

  // All three filters are combined with AND; choices within each filter use OR.
  // Apply identical criteria to the selected area and the comparison area.
  const filteredStateData = useMemo(() => stateData.filter(row =>
    ageFilter.includes(row.ageGroup) &&
    raceFilter.includes(row.raceGroup) &&
    relationshipFilter.includes(row.relationshipGroup)
  ), [stateData, ageFilter, raceFilter, relationshipFilter])
  const filteredComparisonData = useMemo(() => comparisonData.filter(row =>
    ageFilter.includes(row.ageGroup) &&
    raceFilter.includes(row.raceGroup) &&
    relationshipFilter.includes(row.relationshipGroup)
  ), [comparisonData, ageFilter, raceFilter, relationshipFilter])
  const activeFilters = ageFilter.length !== ageGroups.length ||
    raceFilter.length !== raceGroups.length ||
    relationshipFilter.length !== relationshipGroups.length
  const resetFilters = () => {
    setAgeFilter([...ageGroups])
    setRaceFilter([...raceGroups])
    setRelationshipFilter([...relationshipGroups])
  }

  // All three filters determine the matching-victim total and the rate
  // numerators. Each bar chart deliberately ignores only its OWN facet
  // selection when calculating its share, to preserve the baseline.
  const ageData = useMemo(() =>
    calculateFacetedDistribution(stateData, 'ageGroup', ageGroups,
      ageFilter, raceFilter, relationshipFilter),
    [stateData, ageFilter, raceFilter, relationshipFilter]
  )
  const raceData = useMemo(() =>
    calculateFacetedDistribution(stateData, 'raceGroup', raceGroups,
      ageFilter, raceFilter, relationshipFilter),
    [stateData, ageFilter, raceFilter, relationshipFilter]
  )
  const relationshipData = useMemo(() =>
    calculateFacetedDistribution(stateData, 'relationshipGroup', relationshipGroups,
      ageFilter, raceFilter, relationshipFilter),
    [stateData, ageFilter, raceFilter, relationshipFilter]
  )

  const comparisonAgeData = useMemo(() =>
    calculateFacetedDistribution(comparisonData, 'ageGroup', ageGroups,
      ageFilter, raceFilter, relationshipFilter),
    [comparisonData, ageFilter, raceFilter, relationshipFilter]
  )
  const comparisonRaceData = useMemo(() =>
    calculateFacetedDistribution(comparisonData, 'raceGroup', raceGroups,
      ageFilter, raceFilter, relationshipFilter),
    [comparisonData, ageFilter, raceFilter, relationshipFilter]
  )
  const comparisonRelationshipData = useMemo(() =>
    calculateFacetedDistribution(comparisonData, 'relationshipGroup', relationshipGroups,
      ageFilter, raceFilter, relationshipFilter),
    [comparisonData, ageFilter, raceFilter, relationshipFilter]
  )

  const rateSelectedCode = isNational ? 'US' : (stateData[0]?.stateAbbr ?? selectedState.trim().toUpperCase())
  const rateComparisonCode = isNational && compareTo === 'none'
    ? undefined : compareTo === 'none' || compareTo === 'us' ? 'US' : compareTo
  const rateComparisonName = isNational && compareTo === 'none'
    ? undefined
    : compareTo === 'none' || compareTo === 'us'
      ? 'U.S. pooled' : comparisonName ?? compareTo

  // Rate denominators are taken from the existing SEER aggregate; filtered
  // victim counts come from the joint age × race × relationship CSV.
  // The old 1976–2024 age series is valid only if no race subgroup is selected.
  const ageRatePeriod = periodLabel
  const partialAsianSelection = raceFilter.includes('Asian') !==
    raceFilter.includes('Native Hawaiian / Pacific Islander')
  const ageRateCategories = RATE_AGES.filter(age => ageFilter.includes(age))
  const raceRateCategories = RATE_RACES.filter(race =>
    race === 'Asian / Pacific Islander'
      ? raceFilter.includes('Asian') || raceFilter.includes('Native Hawaiian / Pacific Islander')
      : raceFilter.includes(race))

  const filteredRateData = useMemo(() => {
    if (rateData.length === 0) return []
    const result = buildFilteredRateRecords(
      rateSelectedCode, filteredStateData, rateData, ageFilter, raceFilter)
    if (rateComparisonCode && rateComparisonCode !== rateSelectedCode) {
      const comparisonRows = compareTo !== 'none'
        ? filteredComparisonData
        : periodData.filter(row => usStateCodes.has(row.stateAbbr) &&
          ageFilter.includes(row.ageGroup) && raceFilter.includes(row.raceGroup) &&
          relationshipFilter.includes(row.relationshipGroup))
      result.push(...buildFilteredRateRecords(
        rateComparisonCode, comparisonRows, rateData, ageFilter, raceFilter))
    }
    return result
  }, [rateData, rateSelectedCode, rateComparisonCode, filteredStateData,
      filteredComparisonData, compareTo, periodData, ageFilter, raceFilter,
      relationshipFilter])

  const totalVictims = filteredStateData.reduce((sum, row) => sum + row.count, 0)
  const comparisonVictims = filteredComparisonData.reduce((sum, row) => sum + row.count, 0)

  // Do not carry over selections to a different state or comparison.
  useEffect(() => {
    setSelectedAge(null)
    setSelectedRace(null)
    setSelectedRelationship(null)
  }, [selectedState, compareTo, ageFilter, raceFilter, relationshipFilter])

  useEffect(() => {
    setCompareTo('none')
  }, [selectedState])

  const toggleSelection = (
    current: BarSelection,
    label: string,
    source: Source
  ): BarSelection =>
    current?.label === label && current.source === source
      ? null
      : { label, source }

  return (
    <div className="demographics-content" style={{
      backgroundColor: 'var(--paper)',
      color: 'var(--near-black)',
      padding: '0',
      fontFamily: 'inherit'
    }}>
      <div className="dc-toolbar">
        <div className="dc-toolbar-top">
          <p>Showing: <strong>{selectedLabel}</strong></p>
          <button type="button" onClick={resetFilters} disabled={!activeFilters}>Reset demographic filters</button>
        </div>
        <div className="dc-filter-grid" aria-label="Demographic filters and comparison">
          <div className="dc-compare-filter">
            <label htmlFor="demographic-comparison" className="dc-compare-label">Compare with</label>
            <select
              id="demographic-comparison"
              value={compareTo}
              onChange={event => setCompareTo(event.target.value)}
              className="dc-compare-select"
            >
              <option value="none">No comparison</option>
              {!isNational && <option value="us">U.S. pooled (50 states + D.C.)</option>}
              {comparisonOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <FacetFilter title="Age" groups={ageGroups} selected={ageFilter} onChange={setAgeFilter} />
          <FacetFilter title="Race" groups={raceGroups} selected={raceFilter} onChange={setRaceFilter} />
          <FacetFilter title="Relationship" groups={relationshipGroups} selected={relationshipFilter} onChange={setRelationshipFilter} />
        </div>

        {!loading && !error && compareTo !== 'none' && (
          <div className="dc-legend">
            <span><span aria-hidden="true" style={{
              display: 'inline-block', background: SELECTED_COLOR, width: '12px',
              height: '12px', marginRight: '7px'
            }} />{selectedLabel}</span>
            <span><span aria-hidden="true" style={{
              display: 'inline-block', background: COMPARISON_COLOR, width: '12px',
              height: '12px', marginRight: '7px'
            }} />{comparisonName}</span>
          </div>
        )}
        <details className="dc-info-disclosure dc-filter-help">
          <summary>How the filters and comparisons work</summary>
          <p>Choose which age, race, and relationship categories to display. A bar keeps its
            percentage of the wider group rather than becoming 100% when you select it.
            The other filters change the victims included in each calculation;
            the matching total and rate charts apply all three filters.</p>
        </details>
      </div>

      {loading && <p>Loading demographic data...</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && (
        <>
          <p className="dc-total-count">
            <strong>{totalVictims.toLocaleString()}</strong> matching female victim records in {selectedLabel} ({periodLabel})
            {activeFilters && <> · {stateData.reduce((sum, row) => sum + row.count, 0).toLocaleString()} before filtering</>}
          </p>
          {compareTo !== 'none' && (
            <p className="dc-total-count">
              <strong>{comparisonVictims.toLocaleString()}</strong> matching female victim records in {comparisonName} ({periodLabel})
            </p>
          )}

          {totalVictims === 0 ? (
            <p className="dc-no-results">No matching records for this geography and filter combination. Try selecting more groups or reset the filters.</p>
          ) : (
            <>
              <p className="dc-method-summary">
                <strong>Time periods:</strong> distribution bars {periodLabel}; age rates {ageRatePeriod};
                race rates and heatmap 1990–2024. Select any bar for its victim count.
              </p>
              <details className="dc-info-disclosure dc-method-details">
                <summary>How to interpret the charts and rates</summary>
                <p>Bar-chart percentages use {periodLabel} and show only the categories chosen in each filter.
                  Percentages are calculated before applying that chart's own category filter but after the other
                  filters, so visible bars may sum to less than 100%. The matching total and recorded rates
                  apply all three filters.</p>
                <p>Age rates use {ageRatePeriod}{raceNarrowed
                  ? ' because race-specific population denominators begin in 1990' : ''}.
                  Race rates and the age × race heatmap use 1990–2024. Rates divide recorded victims
                  by matching female population person-years, not by the filtered victim total.</p>
                {partialAsianSelection && <p>SEER combines Asian and Pacific Islander populations;
                  rates requiring just one of those groups are marked unavailable.</p>}
                {ageFilter.length !== ageGroups.length && ageFilter.includes('Unknown') &&
                  <p>Unknown ages cannot contribute to rates for selected age bands.</p>}
                {raceNarrowed && raceFilter.includes('Unknown') &&
                  <p>Unknown races cannot contribute to race-filtered population rates.</p>}
              </details>
              <div className="dc-analyses-grid">
                <div className="dc-main-chart-stack">
                  <div className="dc-topic-row">
              <DistributionChart
                title="Victim age"
                labelKind="age"
                periodLabel={periodLabel}
                selectedState={selectedLabel}
                selectedRows={ageData}
                visibleLabels={ageFilter}
                comparisonName={comparisonName}
                comparisonRows={compareTo === 'none' ? undefined : comparisonAgeData}
                selection={selectedAge}
                onToggle={(label, source) =>
                  setSelectedAge(current => toggleSelection(current, label, source))
                }
              />

                {ratesLoading ? (
                  <section className="dc-panel dc-rate-panel"><h3>Recorded rates</h3><p>Loading population-adjusted rates…</p></section>
                ) : ratesError ? (
                  <section className="dc-panel dc-rate-panel" role="alert"><h3>Recorded rates unavailable</h3><p>{ratesError}</p></section>
                ) : (
                  <RateDotPlot
                    title="Age-specific recorded rates"
                    note="Rates for the selected demographic subset; dots are hidden for unselected age bands."
                    periodLabel={ageRatePeriod}
                    dimension="age"
                    selectedName={selectedLabel}
                    selectedCode={rateSelectedCode}
                    comparisonName={rateComparisonName}
                    comparisonCode={rateComparisonCode}
                    rateRows={filteredRateData}
                    visibleCategories={ageRateCategories}
                  />

                )}
                </div>
                <div className="dc-topic-row">
              <DistributionChart
                title="Victim race"
                labelKind="race"
                periodLabel={periodLabel}
                selectedState={selectedLabel}
                selectedRows={raceData}
                visibleLabels={raceFilter}
                comparisonName={comparisonName}
                comparisonRows={compareTo === 'none' ? undefined : comparisonRaceData}
                selection={selectedRace}
                onToggle={(label, source) =>
                  setSelectedRace(current => toggleSelection(current, label, source))
                }
              />

                {ratesLoading ? (
                  <section className="dc-panel dc-rate-panel"><h3>Recorded rates</h3><p>Loading population-adjusted rates…</p></section>
                ) : ratesError ? (
                  <section className="dc-panel dc-rate-panel" role="alert"><h3>Recorded rates unavailable</h3><p>{ratesError}</p></section>
                ) : (
                  <RateDotPlot
                    title="Race-specific recorded rates"
                    note="Rates for the selected demographic subset; detailed race denominators begin in 1990."
                    periodLabel="1990–2024"
                    dimension="race"
                    selectedName={selectedLabel}
                    selectedCode={rateSelectedCode}
                    comparisonName={rateComparisonName}
                    comparisonCode={rateComparisonCode}
                    rateRows={filteredRateData}
                    visibleCategories={raceRateCategories}
                  />

                )}
                </div>
                  <div className="dc-topic-row dc-topic-row-relationship">
              <DistributionChart
                title="Victim–offender relationship"
                labelKind="relationship"
                periodLabel={periodLabel}
                selectedState={selectedLabel}
                selectedRows={relationshipData}
                visibleLabels={relationshipFilter}
                comparisonName={comparisonName}
                comparisonRows={compareTo === 'none' ? undefined : comparisonRelationshipData}
                selection={selectedRelationship}
                onToggle={(label, source) =>
                  setSelectedRelationship(current => toggleSelection(current, label, source))
                }
                note={
                  'Unknown means the relationship was recorded as unknown. ' +
                  'Unavailable means that victim-specific relationship ' +
                  'information was not retained. Multiple groups means ' +
                  'different broad known relationship groups were recorded.'
                }
              />
                  </div>
                </div>
                <div className="dc-heatmap-column">
                  {ratesLoading || ratesError ? (
                    <section className="dc-panel dc-heatmap-panel">
                      <h3>Age × Race Heatmap</h3>
                      <p>{ratesError || 'Loading population-adjusted rates…'}</p>
                    </section>
                  ) : (
                  <AgeRaceHeatmap
                    selectedName={selectedLabel}
                    selectedCode={rateSelectedCode}
                    rateRows={filteredRateData}
                    visibleAges={ageRateCategories}
                    visibleRaces={raceRateCategories}
                  />
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}

      <PaulamiComparisons selectedState={selectedState} />

      <details className="dc-info-disclosure dc-final-methods">
        <summary>Additional data definitions and limitations</summary>
        <p>
        Bar charts display only chosen categories. Their percentages use all categories of the chart's
        own dimension in the denominator, but respect the other two filters and the time period.
        Thus choosing one race preserves its share of the wider context; the age and relationship
        distributions describe only victims of that selected race.
        The matching-victim total applies all filters. When race is narrowed, all bar charts switch
        to 1990–2024 alongside age-rate dots; race-rate dots and the heatmap always use 1990–2024.
        The U.S. comparison pools records from the 50 states and D.C. (including the selected
        state), rather than averaging state percentages. Bar percentages are not population-adjusted
        homicide rates. SHR reporting completeness varies by state and year; included cases
        are a proxy for femicide, not verified gender-motivated killings.
        </p>
      </details>
    </div>
  )
}
