import { FloatingTooltip } from '../../shared/components/FloatingTooltip'
import { useEffect, useMemo, useRef, useState } from 'react'
import './demographics.css'
import './demographics-navigation.css'
import ChartInfo from './ChartInfo'
import PaulamiComparisons, { SUPPLEMENTARY_PERIOD } from './PaulamiComparisons'
import NationalTrendSection, { NATIONAL_TREND_PERIOD } from '../national-trend/NationalTrendSection'
import JaneDoeSection, { JANE_DOE_PERIOD } from '../jane-doe/JaneDoeSection'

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
  onSelectedStateChange?: (abbr: string) => void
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

type DemographicsTab = 'race' | 'age' | 'ageRace' | 'relationships' | 'methods' | 'nationalTrend' | 'janeDoe'
const TABS: { id: DemographicsTab; label: string }[] = [
  { id: 'race', label: 'Victim Race' },
  { id: 'age', label: 'Victim Age' },
  { id: 'ageRace', label: 'Compare Age & Race' },
  { id: 'relationships', label: 'Victim–Offender Relationships' },
  { id: 'methods', label: 'Methods of Killing' },
  { id: 'nationalTrend', label: 'National Trends' },
  { id: 'janeDoe', label: 'The Women We Can’t Count' }
]

// Short, independent narratives: visitors can follow the suggested order or open any tab.
// These prompts deliberately avoid fixed numeric claims that would become incorrect
// when visitors change the state, comparison, or demographic filters.
type TopicStory = {
  headline: string
  intro: string
  notice: string
  explore: string
  transition: string
  next: DemographicsTab | null
}

const TOPIC_STORIES: Record<DemographicsTab, TopicStory> = {
  race: {
    headline: 'Does the largest share mean the highest recorded rate?',
    intro: 'The group with the largest share of recorded victims is not necessarily the group with the highest population-adjusted rate. These two views help explain why the size of the population matters.',
    notice: 'Look at which racial group has the largest share of victims, then check which has the highest recorded rate. Do they tell the same story?',
    explore: 'Select another state, or choose a comparison area. Is the pattern the same?',
    transition: 'Race is only one part of the picture. How do the recorded patterns change across different ages?',
    next: 'age'
  },
  age: {
    headline: 'At what ages are women most affected?',
    intro: 'Counts and percentages show how recorded victims are distributed across age groups. Age-specific rates add context by accounting for how many women are in each group.',
    notice: 'Compare the age group with the largest share of victims against the group with the highest recorded rate. Are they the same?',
    explore: 'Switch states and compare the age profiles. Which differences stand out?',
    transition: 'We have looked at age and race separately. What becomes visible when we examine them together?',
    next: 'ageRace'
  },
  ageRace: {
    headline: 'What changes when we consider age and race together?',
    intro: 'A single demographic category can hide differences within it. The heatmap brings age and race together to show how recorded rates vary across their combinations.',
    notice: 'Look for high-rate cells, but check the small-count markers before interpreting unusually large values. Some rates may be unavailable because matching population denominators are missing.',
    explore: 'Compare your state with the national view. Which age–race combinations look different?',
    transition: 'The demographic patterns tell us who is represented in the records. What is known about the relationships between victims and offenders?',
    next: 'relationships'
  },
  relationships: {
    headline: 'What do we know about the people involved?',
    intro: 'Victim–offender relationships can help describe the circumstances of a killing. However, many records contain unknown or unavailable relationship information.',
    notice: 'Which known relationship categories stand out? Notice how much information is recorded as unknown or unavailable before drawing conclusions.',
    explore: 'Change states, then expand the intimate-partner subsection to investigate those records more closely. Its supplementary charts have their own data definitions.',
    transition: 'Relationships are one part of the circumstances. What do the records tell us about the methods used?',
    next: 'methods'
  },
  methods: {
    headline: 'How were these killings recorded as having occurred?',
    intro: 'The recorded method or weapon offers another perspective on the circumstances of female homicides. It describes what was documented, not why a killing occurred.',
    notice: 'Which weapon categories are most common in the selected area? Pay attention to any unknown or missing categories.',
    explore: 'Select another state and see whether the distribution changes. These supplementary records have their own selection criteria.',
    transition: 'These charts show circumstances recorded in individual cases. What changes when we look at recorded homicide rates across nearly five decades?',
    next: 'nationalTrend'
  },
  nationalTrend: {
    headline: 'How have recorded female homicide rates changed over time?',
    intro: 'Looking at annual homicide rates gives us a longer historical view. This chart tracks female victims with at least one recorded male offender across the 50 states and D.C. The selected area, comparison, and demographic filters do not affect this national series.',
    notice: 'Look for changes in the rate over several years, rather than focusing on individual peaks. The event markers provide historical context, but do not establish what caused those changes.',
    explore: 'Hover over a year to compare its count and rate, then expand the event descriptions. How do patterns differ before and after the marked years?',
    transition: 'Even a long national series depends on what was recorded. What happens when a woman cannot be identified?',
    next: 'janeDoe'
  },
  janeDoe: {
    headline: 'Who might be missing from the counts?',
    intro: 'When a woman cannot be identified, connecting her death to other records is difficult. These national figures cover different groups of unidentified women. Subtracting one total from the other cannot estimate missing femicides. The selected area, comparison, and demographic filters do not apply.',
    notice: 'The NamUs figures include unidentified women regardless of cause of death, while the Women Count USA figures refer to documented Jane Does killed by men. These are not matched case-by-case records.',
    explore: 'Hover over each decade and compare the figures. What additional information would be needed to determine which deaths involved homicide, or to link individual cases across sources?',
    transition: 'Numbers can reveal patterns, but they cannot represent every life or resolve gaps in reporting and identification. You can return to any earlier exploration.',
    next: null
  }
}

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
      data-tooltip={`${sourceName}: ${row.count.toLocaleString()} victims`}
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
  periodLabel?: string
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
      <div className="dc-chart-heading"><h4>{title}</h4>
        <ChartInfo title={title} text={<>
          <p>{labelKind === 'race'
          ? 'This chart shows each racial group’s share of recorded female homicide victims. Compare it with the rate chart: percentages alone do not account for differences in population size.'
          : labelKind === 'age'
            ? 'This chart shows the age distribution of recorded victims, not the likelihood of homicide within each age group.'
            : 'These categories describe the recorded relationship to an offender. Unknown and unavailable relationships should not be interpreted as stranger homicides.'}</p>
          <p style={{ marginTop: '6px' }}>Percentages use all recorded female victims matching the other demographic filters in each area, including categories hidden by this chart’s own filter.</p>
        </>} />
        {periodLabel && <span className="dc-period">{periodLabel}</span>}
      </div>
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
  showPeriod = false,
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
  showPeriod?: boolean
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
    if (!row || row.rate === null) return 'unavailable'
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
      <div className="dc-chart-heading"><h4>{title}</h4>
        <ChartInfo title={title} text={dimension === 'race'
          ? 'These rates account for each racial group’s female population, rather than its percentage of all victims. They are crude recorded rates for 1990–2024, not age-standardized; differences in reporting and age structure may affect comparisons.'
          : 'These rates divide recorded victims by the matching female population exposure for each age group. They are crude recorded rates, and reporting may be incomplete.'} />
        {showPeriod && <span className="dc-period">{periodLabel}</span>}
      </div>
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
                      data-tooltip={`${comparisonName}: ${format(pair.comparison)}`} />
                    <span className="dc-dot-value dc-dot-value-comparison"
                      aria-hidden="true" style={valuePosition(b)}>{format(pair.comparison)}</span>
                  </>
                )}
                {validA && (
                  <>
                    <span className="dc-dot-point dc-dot-point-selected"
                      aria-hidden="true" style={{left: `${xA}%`}}
                      data-tooltip={`${selectedName}: ${format(pair.selected)}`} />
                    <span className="dc-dot-value dc-dot-value-selected"
                      aria-hidden="true" style={valuePosition(a)}>{format(pair.selected)}</span>
                  </>
                )}
                {!validA && !validB && <span className="dc-dot-no-rate">Rate unavailable</span>}
              </div>
            </div>
          )
        })}
      </div>

      <p className="dc-rate-key">Victims per 100,000 women per year · * fewer than 10 victim records</p>
      <details className="dc-panel-details">
        <summary>How these rates are calculated</summary>
        <p>{note}</p>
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
  const [activeCell, setActiveCell] = useState<HTMLTableCellElement | null>(null)

  const data = rateRows.filter(row =>
    row.period === '1990–2024' &&
    row.geography === selectedCode &&
    row.dimension === 'age_race'
  )

  const lookUp = new Map(
    data.map(row => [`${row.raceGroup}|${row.ageGroup}`, row])
  )

  // Use the actual highest available rate among displayed cells, including
  // small-count cells. No percentile cap or color saturation below the max.
  const visibleRates = data.filter(row =>
    visibleAges.includes(row.ageGroup) &&
    visibleRaces.includes(row.raceGroup) &&
    row.rate !== null && Number.isFinite(row.rate)
  ).map(row => row.rate as number)
  const colorMax = Math.max(0, ...visibleRates)

  // Gold -> pale neutral -> site teal. CSS variables keep the endpoints
  // aligned with the shared theme if the palette changes later.
  const rateColorAt = (ratio: number) => {
    const t = Math.max(0, Math.min(1, ratio))
    if (t <= 0.5) {
      return `color-mix(in srgb, var(--gold) ${(1 - t * 2) * 100}%, #F1F1E8)`
    }
    return `color-mix(in srgb, #F1F1E8 ${(2 - t * 2) * 100}%, var(--teal))`
  }

  const raceShortLabels: Record<string, string> = {
    'White': 'White',
    'Black': 'Black',
    'American Indian / Alaska Native': 'AI/AN',
    'Asian / Pacific Islander': 'Asian/PI'
  }

  return (
    <section className="dc-panel dc-heatmap-panel">
      <div className="dc-chart-heading"><h4>Age × Race Heatmap — {selectedName}</h4>
        <ChartInfo title="Age by race heatmap" text="Each cell is a recorded homicide rate for a specific victim-age and race group (1990–2024). Color represents the rate within this view, not an absolute comparison across states; small-count cells warrant caution." />
      </div>
      <p className="dc-chart-cue">The color scale applies to this view. Select a cell for details.</p>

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
              <th key={race} scope="col" aria-label={race} data-tooltip={race}
                tabIndex={raceShortLabels[race] !== race ? 0 : undefined} style={{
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
              {visibleRaces.map(race => {
                const row = lookUp.get(`${race}|${age}`)
                const valid = row?.rate !== null && row?.rate !== undefined
                const lowCount = valid && row.victimRecords < 10
                const ratio = valid && colorMax > 0 ? Math.min(1, row.rate! / colorMax) : 0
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
                    data-cell={`${race}|${age}`}
                    onMouseEnter={event => setActiveCell(event.currentTarget)}
                    onMouseLeave={() => setActiveCell(null)}
                    onFocus={event => setActiveCell(event.currentTarget)}
                    onBlur={() => setActiveCell(null)}
                    onClick={event => setActiveCell(event.currentTarget)}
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

                    {activeCell?.dataset.cell === `${race}|${age}` && (
                      <FloatingTooltip anchor={activeCell}>
                        <strong style={{ display: 'block', marginBottom: '4px' }}>
                          {race} · {age}
                        </strong>
                        <div>
                          Rate: <strong>
                            {valid ? row.rate!.toFixed(2) : 'Unavailable'}
                          </strong>
                          {valid && ' per 100,000 women per year'}
                        </div>
                        <div>Victims: <strong>{count.toLocaleString()}</strong></div>
                        <div>
                          Summed annual female population:{' '}
                          <strong>{(row?.femalePersonYears ?? 0).toLocaleString()}</strong>
                        </div>
                        {lowCount && (
                          <div style={{ color: 'var(--gold-ink)', marginTop: '4px' }}>
                            Small count — interpret cautiously
                          </div>
                        )}
                      </FloatingTooltip>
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
        <span>Lower rate</span>
        <div aria-hidden="true" style={{
          height: '12px', width: '140px',
          background: `linear-gradient(to right, ${rateColorAt(0)} 0%, ${rateColorAt(0.5)} 50%, ${rateColorAt(1)} 100%)`
        }} />
        <span>Highest displayed rate: {colorMax.toFixed(2)} per 100,000 women per year</span>
      </div>
      <p className="dc-rate-key">Small corner dot = fewer than 10 records · — = rate unavailable.</p>
      <details className="dc-panel-details">
        <summary>Heatmap scale and limitations</summary>
        <p>Rates respond to the selected filters. AI/AN means American Indian / Alaska Native;
          Asian/PI means Asian / Pacific Islander. The color scale runs from 0 to the
          highest available rate in the displayed cells, without clipping.
          A very high rate based on a small number of victims can make other color
          differences less visible; the corner dot identifies counts below 10.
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
      <summary className="site-control"><span className="dc-filter-title">{title}</span><span className="dc-filter-summary">{summary}</span></summary>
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
  selectedState, onSelectedStateChange
}: DemographicsProps) {
  const [data, setData] = useState<DemographicRow[]>([])
  const [compareTo, setCompareTo] = useState('none')
  const [activeTab, setActiveTab] = useState<DemographicsTab>('race')
  const contentRef = useRef<HTMLDivElement>(null)
  const topicNavigationRef = useRef<HTMLElement>(null)
  const topicHeadingRef = useRef<HTMLHeadingElement>(null)
  const [showIntimatePartner, setShowIntimatePartner] = useState(false)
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
  // Align race distribution and race-specific rates to the same 1990–2024 period.
  const firstYear = (raceNarrowed || activeTab === 'race' || activeTab === 'ageRace') ? 1990 : 1976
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
      ? 'United States'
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
  const filterCount = Number(ageFilter.length !== ageGroups.length) +
    Number(raceFilter.length !== raceGroups.length) +
    Number(relationshipFilter.length !== relationshipGroups.length)
  const activeFilters = filterCount > 0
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
      ? 'United States' : comparisonName ?? compareTo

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

  // Preserve comparisons when switching states, unless they now match the selection.
  useEffect(() => {
    if (compareTo === selectedState.toUpperCase() || (selectedState === 'US' && compareTo === 'us')) {
      setCompareTo('none')
    }
  }, [selectedState, compareTo])

  const isDemographicTopic = activeTab !== 'nationalTrend' && activeTab !== 'janeDoe'
  const story = TOPIC_STORIES[activeTab]
  const nextTopic = story.next ? TABS.find(tab => tab.id === story.next) : null
  const raceRatePeriod = '1990–2024'
  const racePeriodsDiffer = activeTab === 'race' && periodLabel !== raceRatePeriod
  const supplementaryPeriodDiffers = periodLabel !== SUPPLEMENTARY_PERIOD
  const showSupplementary = activeTab === 'methods' || (activeTab === 'relationships' && showIntimatePartner)
  const mixedPeriods = racePeriodsDiffer || (showSupplementary && supplementaryPeriodDiffers)
  const topicPeriod = activeTab === 'nationalTrend' ? NATIONAL_TREND_PERIOD
    : activeTab === 'janeDoe' ? JANE_DOE_PERIOD
      : mixedPeriods ? undefined : periodLabel

  // Scroll to the section's natural start so the sticky controls don't cover the new topic.
  const navigateToTopic = (next: DemographicsTab, fromNext = false) => {
    setActiveTab(next)
    window.requestAnimationFrame(() => {
      const content = contentRef.current
      const navigation = topicNavigationRef.current
      const activeButton = navigation?.querySelector('[aria-current="true"]')
      if (navigation && activeButton) {
        const rail = navigation.getBoundingClientRect()
        const button = activeButton.getBoundingClientRect()
        navigation.scrollBy({ left: button.left < rail.left ? button.left - rail.left : Math.max(0, button.right - rail.right) })
      }
      if (content && (fromNext || content.getBoundingClientRect().top < 0)) {
        content.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      if (fromNext) topicHeadingRef.current?.focus({ preventScroll: true })
    })
  }

  const toggleSelection = (
    current: BarSelection,
    label: string,
    source: Source
  ): BarSelection =>
    current?.label === label && current.source === source
      ? null
      : { label, source }

  return (
    <div className="demographics-content" ref={contentRef}>
      {/* Bounded by this demographics section: the sticky bar leaves when the user scrolls past it. */}
      <div className="dc-sticky-bar">
        <div className="dc-sticky-fields" role="group" aria-label="Demographics geographic controls">
          <label htmlFor="dc-area-select">Selected area
            <select className="site-control site-select" id="dc-area-select" value={selectedState.toUpperCase()}
              onChange={event => onSelectedStateChange?.(event.target.value)}
              disabled={!onSelectedStateChange}>
              <option value="US">United States (50 states + D.C.)</option>
              {comparisonOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              {/* Show the current area even before the geography data finishes loading. */}
              {!isNational && !comparisonOptions.some(option => option.value === selectedState.toUpperCase()) &&
                <option value={selectedState.toUpperCase()}>{selectedLabel}</option>}
            </select>
          </label>
          <label htmlFor="demographic-comparison">Compare with
            <select className="site-control site-select" id="demographic-comparison" value={compareTo}
              onChange={event => setCompareTo(event.target.value)}>
              <option value="none">No comparison</option>
              {!isNational && <option value="us">United States (50 states + D.C.)</option>}
              {comparisonOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>
        <nav ref={topicNavigationRef} className="dc-topic-tabs" aria-label="Demographics topics">
          {TABS.map(tab => <button type="button" key={tab.id} className="view-tab dc-topic-tab"
            aria-current={activeTab === tab.id ? 'true' : undefined}
            onClick={() => navigateToTopic(tab.id)}>{tab.label}</button>)}
        </nav>
      </div>

      <header className="dc-story-intro">
        <div className="dc-story-heading">
          <h3 ref={topicHeadingRef} tabIndex={-1}>{story.headline}</h3>
          {topicPeriod && <span className="dc-period">{topicPeriod}</span>}
        </div>
        <p>{story.intro}</p>
      </header>

      {isDemographicTopic && (
      <div className="dc-toolbar dc-toolbar-filters">
        <div className="dc-toolbar-top">
          <div className="dc-filter-grid" aria-label="Persistent demographic filters">
            <FacetFilter title="Age" groups={ageGroups} selected={ageFilter} onChange={setAgeFilter} />
            <FacetFilter title="Race" groups={raceGroups} selected={raceFilter} onChange={setRaceFilter} />
            <FacetFilter title="Relationship" groups={relationshipGroups} selected={relationshipFilter} onChange={setRelationshipFilter} />
          </div>
          <div className="dc-filter-actions">
            <span className="dc-filter-status" role="status">{activeFilters && `${filterCount} filter${filterCount === 1 ? '' : 's'} active`}</span>
            <button className="site-control site-reset" type="button" onClick={resetFilters} disabled={!activeFilters}>Reset demographic filters</button>
          </div>
        </div>
        <details className="dc-info-disclosure dc-filter-help">
          <summary>How filters and comparisons work</summary>
          <p>These filters stay selected as you move between demographics topics. Counts and rates use the matching demographic subset, where matching population denominators exist. A category bar retains its share of the wider group rather than becoming 100% when that category is selected.</p>
          <p>The intimate-partner and weapons charts currently use pre-aggregated records with their own selection criteria. They follow the selected state, but the age/race/relationship filters and comparison dropdown do not recalculate them. They should be interpreted as distinct summaries rather than directly comparable filtered totals.</p>
        </details>
      </div>
      )}

      {loading && <p role="status">Loading demographic data…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && <>
        {isDemographicTopic && <div className="dc-records">
        <p className="dc-total-count">
          <strong>{totalVictims.toLocaleString()}</strong> matching female victim records in {selectedLabel}
          {activeFilters && <> · {stateData.reduce((sum, row) => sum + row.count, 0).toLocaleString()} before filtering</>}
        </p>
        {compareTo !== 'none' && <p className="dc-total-count">
          <strong>{comparisonVictims.toLocaleString()}</strong> matching female victim records in {comparisonName}
        </p>}
        {activeTab === 'methods' && mixedPeriods && <span className="dc-period">{periodLabel}</span>}
        {totalVictims === 0 && <p className="dc-no-results">No matching records for this geography and filter combination. Try resetting the filters.</p>}
        </div>}
        <section className="dc-active-topic" aria-label={TABS.find(tab => tab.id === activeTab)?.label}>
          {racePeriodsDiffer && (
            <p className="dc-story-period-note" role="note">
              <strong>Compare the time periods carefully:</strong> the victim-race distribution currently covers {periodLabel}, while the race-specific recorded rates cover 1990–2024. They are not based on identical periods.
            </p>
          )}
          {activeTab === 'race' && <>
            <div className="dc-topic-row">
              <DistributionChart title="Share of recorded victims by race" labelKind="race" periodLabel={racePeriodsDiffer ? periodLabel : undefined}
                selectedState={selectedLabel} selectedRows={raceData} visibleLabels={raceFilter}
                comparisonName={comparisonName} comparisonRows={compareTo === 'none' ? undefined : comparisonRaceData}
                selection={selectedRace} onToggle={(label, source) => setSelectedRace(current => toggleSelection(current, label, source))} />
              {ratesLoading ? <section className="dc-panel dc-rate-panel"><h3>Recorded rates</h3><p>Loading population-adjusted rates…</p></section>
                : ratesError ? <section className="dc-panel dc-rate-panel" role="alert"><h3>Recorded rates unavailable</h3><p>{ratesError}</p></section>
                : <RateDotPlot title="Race-specific recorded rates"
                    note="Rates for the selected demographic subset; detailed race denominators begin in 1990."
                    periodLabel={raceRatePeriod} showPeriod={racePeriodsDiffer} dimension="race" selectedName={selectedLabel}
                    selectedCode={rateSelectedCode} comparisonName={rateComparisonName}
                    comparisonCode={rateComparisonCode} rateRows={filteredRateData} visibleCategories={raceRateCategories} />}
            </div>
          </>}
          {activeTab === 'age' && <>
            <div className="dc-topic-row">
              <DistributionChart title="Share of recorded victims by age" labelKind="age"
                selectedState={selectedLabel} selectedRows={ageData} visibleLabels={ageFilter}
                comparisonName={comparisonName} comparisonRows={compareTo === 'none' ? undefined : comparisonAgeData}
                selection={selectedAge} onToggle={(label, source) => setSelectedAge(current => toggleSelection(current, label, source))} />
              {ratesLoading ? <section className="dc-panel dc-rate-panel"><h3>Recorded rates</h3><p>Loading population-adjusted rates…</p></section>
                : ratesError ? <section className="dc-panel dc-rate-panel" role="alert"><h3>Recorded rates unavailable</h3><p>{ratesError}</p></section>
                : <RateDotPlot title="Age-specific recorded rates"
                    note="Rates for the selected demographic subset; dots are hidden for unselected age bands."
                    periodLabel={ageRatePeriod} dimension="age" selectedName={selectedLabel}
                    selectedCode={rateSelectedCode} comparisonName={rateComparisonName}
                    comparisonCode={rateComparisonCode} rateRows={filteredRateData} visibleCategories={ageRateCategories} />}
            </div>
          </>}
          {activeTab === 'ageRace' && <>
            {ratesLoading || ratesError
              ? <section className="dc-panel dc-heatmap-panel"><h3>Age × Race Heatmap</h3><p>{ratesError || 'Loading population-adjusted rates…'}</p></section>
              : <div className="dc-single-heatmap"><AgeRaceHeatmap selectedName={selectedLabel} selectedCode={rateSelectedCode}
                  rateRows={filteredRateData} visibleAges={ageRateCategories} visibleRaces={raceRateCategories} /></div>}
          </>}
          {activeTab === 'relationships' && <>
            <div className="dc-relationship-main">
              <DistributionChart title="Share of recorded victims by relationship to the offender" labelKind="relationship" periodLabel={mixedPeriods ? periodLabel : undefined}
                selectedState={selectedLabel} selectedRows={relationshipData} visibleLabels={relationshipFilter}
                comparisonName={comparisonName} comparisonRows={compareTo === 'none' ? undefined : comparisonRelationshipData}
                selection={selectedRelationship} onToggle={(label, source) => setSelectedRelationship(current => toggleSelection(current, label, source))}
                note={'Unknown means the relationship was recorded as unknown. Unavailable means victim-specific relationship information was not retained. Multiple groups means different broad known relationship groups were recorded.'} />
            </div>
            <div className="dc-expansion">
              <button type="button" className="dc-expansion-toggle" aria-expanded={showIntimatePartner}
                aria-controls="dc-intimate-partner-charts" onClick={() => setShowIntimatePartner(v => !v)}>
                <span>Explore intimate-partner homicides</span><span aria-hidden="true">{showIntimatePartner ? '−' : '+'}</span>
              </button>
              {showIntimatePartner && <div id="dc-intimate-partner-charts">
                <PaulamiComparisons selectedState={selectedState} selectedLabel={selectedLabel} view="relationships" showPeriod={mixedPeriods} />
              </div>}
            </div>
          </>}
          {activeTab === 'methods' && <>
            <PaulamiComparisons selectedState={selectedState} selectedLabel={selectedLabel} view="weapons" showPeriod={mixedPeriods} />
          </>}
          {activeTab === 'nationalTrend' && <NationalTrendSection />}
          {activeTab === 'janeDoe' && <JaneDoeSection />}

          <aside className="dc-story-observation" aria-label="Reading guide for this topic">
            <div className="dc-guidance dc-guidance-notice">
              <h4>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                  <circle cx="12" cy="12" r="2.5" />
                </svg>
                What to notice
              </h4>
              <p>{story.notice}</p>
            </div>
            <div className="dc-guidance dc-guidance-explore">
              <h4>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="m6 3 12 9-5 .8-2.3 4.5L6 3ZM15 16l2.5 4M13 4l2-2M19 7l3-1" />
                </svg>
                Try exploring
              </h4>
              <p>{story.explore}</p>
            </div>
          </aside>
          <div className="dc-story-transition">
            <p>{story.transition}</p>
            {story.next && nextTopic ? (
              <button type="button" className="dc-story-next" onClick={() => navigateToTopic(story.next!, true)}>
                Next: {nextTopic.label} <span aria-hidden="true">→</span>
              </button>
            ) : (
              <button type="button" className="dc-story-next" onClick={() => navigateToTopic('race', true)}>
                Return to Victim Race <span aria-hidden="true">↺</span>
              </button>
            )}
          </div>
        </section>
        <details className="dc-info-disclosure dc-final-methods">
          <summary>Additional data definitions and limitations</summary>
          <p>The demographic charts use homicide records from the FBI Supplementary Homicide Reports (SHR). Bar charts show the share of recorded victims in the selected groups and reflect the active demographic filters. Race distributions and race rates use 1990–2024 for a matching comparison; age rates use 1976–2024 unless race filtering requires 1990–2024. The U.S. pool includes 50 states and D.C. Rates divide recorded victims by female population person-years and are crude, not age-standardized. SHR reporting completeness varies; included cases are a proxy for femicide, not verified gender-motivated killings.</p>
        </details>
      </>}
    </div>
  )
}
