export const METRICS = [
  { key: 'female_victims_per_100k_women', title: 'Female homicide rate', unit: 'per 100,000 women', higherIsWorse: true, decimals: 2 },
  { key: 'poverty_rate', title: 'Poverty rate', unit: '%', higherIsWorse: true, decimals: 1 },
  { key: 'uninsured_rate_under65', title: 'Uninsured, under 65', unit: '%', higherIsWorse: true, decimals: 1 },
  { key: 'pct_ba_plus_25', title: 'Bachelor’s degree or higher, adults 25+', unit: '%', higherIsWorse: false, decimals: 1 },
] as const

export type Metric = typeof METRICS[number]
type MetricKey = Metric['key']
type Rates = Record<MetricKey, number | null>
type StateData = { abbr: string; years: Map<number, Rates> }
export type Trends = {
  years: number[]
  states: Map<string, StateData>
  national: Map<number, Map<MetricKey, number>>
}
export type TrendPoint = { year: number; state: number | null; national: number | null }
export const REPORTING_GAP = [2020.5, 2022.5] as const

const START_YEAR = 2005
const COLUMNS = ['state_fips', 'state_abb', 'year', 'pop_total', 'pop_female', 'female_victims', ...METRICS.map(metric => metric.key)].join(',')

/** The export contains only FIPS, abbreviations, years, and unquoted numbers or blanks. */
export function parseTrends(csv: string): Trends {
  const [header, ...rows] = csv.trim().split(/\r?\n/)
  if (header !== COLUMNS || !rows.length) throw new Error('Unexpected state trends data format.')
  const states = new Map<string, StateData>()
  const totals = new Map<number, Map<MetricKey, { numerator: number; denominator: number }>>()
  let lastYear = START_YEAR
  const numeric = (value: string) => {
    if (!value.trim()) return null
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error('Invalid state trends value.')
    return parsed
  }
  for (const row of rows) {
    const [code, abbr, textYear, ...values] = row.split(',')
    const fips = code.padStart(2, '0')
    const year = Number(textYear)
    if (!/^\d{1,2}$/.test(code) || !/^[A-Z]{2}$/.test(abbr) || !Number.isInteger(year) || year < 1976 || year > 2100 || values.length !== 7) {
      throw new Error('Invalid state trends row.')
    }
    const [population, women, victims, homicide, poverty, uninsured, education] = values.map(numeric)
    const rates = {
      female_victims_per_100k_women: homicide,
      poverty_rate: poverty,
      uninsured_rate_under65: uninsured,
      pct_ba_plus_25: education,
    }
    const state = states.get(fips) ?? { abbr, years: new Map() }
    if (state.abbr !== abbr || state.years.has(year)) throw new Error('Duplicate or inconsistent state trends row.')
    state.years.set(year, rates)
    states.set(fips, state)
    lastYear = Math.max(lastYear, year)

    const annual = totals.get(year) ?? new Map()
    for (const metric of METRICS) {
      const isHomicide = metric === METRICS[0]
      if (isHomicide && abbr === 'FL') continue
      const denominator = isHomicide ? women : population
      const value = isHomicide ? victims : rates[metric.key]
      if (denominator === null || value === null) continue
      const total = annual.get(metric.key) ?? { numerator: 0, denominator: 0 }
      total.numerator += isHomicide ? value : value * denominator
      total.denominator += denominator
      annual.set(metric.key, total)
    }
    totals.set(year, annual)
  }
  const national: Trends['national'] = new Map()
  for (const [year, totalsByMetric] of totals) {
    const annual = new Map<MetricKey, number>()
    for (const [key, { numerator, denominator }] of totalsByMetric) {
      if (denominator > 0) annual.set(key, numerator / denominator * (key === METRICS[0].key ? 100_000 : 1))
    }
    national.set(year, annual)
  }
  return { years: Array.from({ length: lastYear - START_YEAR + 1 }, (_, index) => START_YEAR + index), states, national }
}

export function metricSeries(data: Trends, fips: string, key: MetricKey): TrendPoint[] {
  const state = data.states.get(fips)
  return data.years.map(year => ({
    year,
    state: state?.years.get(year)?.[key] ?? null,
    national: data.national.get(year)?.get(key) ?? null,
  }))
}

let cached: Trends | undefined
export async function loadTrends(signal: AbortSignal) {
  if (cached) return cached
  const response = await fetch(`${import.meta.env.BASE_URL}data/socioeconomic/state_trends.csv`, { signal })
  if (!response.ok) throw new Error(`Could not load trends (${response.status}).`)
  cached = parseTrends(await response.text())
  return cached
}
