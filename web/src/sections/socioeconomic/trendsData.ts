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

/** One value per chart year (data.years); null where there is no data. */
export type Series = (number | null)[]

export function nationalSeries(data: Trends, key: MetricKey): Series {
  return data.years.map(year => data.national.get(year)?.get(key) ?? null)
}

export function stateSeries(data: Trends, fips: string, key: MetricKey): Series {
  const state = data.states.get(fips)
  return data.years.map(year => state?.years.get(year)?.[key] ?? null)
}

let cached: Trends | undefined
export async function loadTrends(signal: AbortSignal) {
  if (cached) return cached
  const response = await fetch(`${import.meta.env.BASE_URL}data/socioeconomic/state_trends.csv`, { signal })
  if (!response.ok) throw new Error(`Could not load trends (${response.status}).`)
  cached = parseTrends(await response.text())
  return cached
}

// ---- Counties ----------------------------------------------------------------------
// public/data/socioeconomic/county_trends.csv comes from the Streamlit reference's
// scripts/county_trends.sql (SAIPE poverty, SAHIE uninsured, ACS 1-year education and
// female population, FBI SHR county victims). The file is optional: without it the
// charts show the state and US lines only.

/** County homicide rates pool victims and women over this many years, because single
 *  county-years have few victims and jump around. */
export const COUNTY_HOMICIDE_YEARS = 3

type CountyYear = { women: number | null; victims: number | null; rates: Rates }
export type CountyData = { name: string; stateFips: string; years: Map<number, CountyYear> }
export type CountyTrends = Map<string, CountyData>

const COUNTY_COLUMNS = ['county_fips', 'state_fips', 'county_name', 'year', 'pop_total', 'pop_female',
  'female_victims', ...METRICS.map(metric => metric.key)].join(',')

/** Splits one CSV line, allowing double-quoted fields (county names can be quoted). */
function splitCsvLine(line: string) {
  const fields: string[] = []
  let field = '', quoted = false
  for (let index = 0; index < line.length; index++) {
    const char = line[index]
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') { field += '"'; index++ }
      else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ',') { fields.push(field); field = '' }
    else field += char
  }
  fields.push(field)
  return fields
}

export function parseCountyTrends(csv: string): CountyTrends {
  const [header, ...rows] = csv.trim().split(/\r?\n/)
  if (header !== COUNTY_COLUMNS || !rows.length) throw new Error('Unexpected county trends data format.')
  const numeric = (value: string) => {
    if (!value.trim()) return null
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error('Invalid county trends value.')
    return parsed
  }
  const counties: CountyTrends = new Map()
  for (const row of rows) {
    const [code, stateCode, name, textYear, ...values] = splitCsvLine(row)
    const year = Number(textYear)
    if (!/^\d{4,5}$/.test(code) || !/^\d{1,2}$/.test(stateCode) || !Number.isInteger(year) || values.length !== 7) {
      throw new Error('Invalid county trends row.')
    }
    const fips = code.padStart(5, '0')
    const [, women, victims, homicide, poverty, uninsured, education] = values.map(numeric)
    const county = counties.get(fips) ?? { name, stateFips: stateCode.padStart(2, '0'), years: new Map() }
    if (!county.name && name) county.name = name
    county.years.set(year, {
      women, victims,
      rates: {
        female_victims_per_100k_women: homicide,
        poverty_rate: poverty,
        uninsured_rate_under65: uninsured,
        pct_ba_plus_25: education,
      },
    })
    counties.set(fips, county)
  }
  return counties
}

/** A county's values for each chart year. The homicide rate is a rolling rate: victims added
 *  up over COUNTY_HOMICIDE_YEARS years ÷ women added up over the same years × 100,000. A single
 *  missing population year between two known years (the ACS skipped 2020) is filled with their
 *  average, since populations change slowly; missing victim counts stay missing. */
export function countySeries(county: CountyData | undefined, years: number[], key: MetricKey): Series {
  if (!county) return years.map(() => null)
  if (key !== METRICS[0].key) return years.map(year => county.years.get(year)?.rates[key] ?? null)

  const women = (year: number) => {
    const known = county.years.get(year)?.women ?? null
    if (known !== null) return known
    const before = county.years.get(year - 1)?.women ?? null
    const after = county.years.get(year + 1)?.women ?? null
    return before !== null && after !== null ? (before + after) / 2 : null
  }
  return years.map(year => {
    let victims = 0, population = 0
    for (let offset = 0; offset < COUNTY_HOMICIDE_YEARS; offset++) {
      const v = county.years.get(year - offset)?.victims ?? null
      const w = women(year - offset)
      if (v === null || w === null) return null
      victims += v
      population += w
    }
    return population > 0 ? victims / population * 100_000 : null
  })
}

let countyCache: Promise<CountyTrends | null> | undefined
/** Loads the county file once. Resolves to null when the file is not in this build. */
export function loadCountyTrends(): Promise<CountyTrends | null> {
  countyCache ??= fetch(`${import.meta.env.BASE_URL}data/socioeconomic/county_trends.csv`).then(async response => {
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`Could not load county trends (${response.status}).`)
    const text = await response.text()
    // Vite's dev server answers unknown paths with index.html instead of a 404.
    if (text.trimStart().startsWith('<')) return null
    return parseCountyTrends(text)
  }).catch(error => { countyCache = undefined; throw error })
  return countyCache
}
