import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { DataIndex } from '../src/shared/types'
import type { Areas, GeographyData } from '../src/shared/geography'
import { METRICS, countySeries, nationalSeries, parseCountyTrends, parseTrends } from '../src/sections/socioeconomic/trendsData'

const csv = readFileSync('public/data/socioeconomic/state_trends.csv', 'utf8')
const geo = JSON.parse(readFileSync('public/data/shr/index.json', 'utf8')) as GeographyData
const data = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as DataIndex
const texas = JSON.parse(readFileSync('public/data/shr/counties/48.geojson', 'utf8')) as Areas

// Texas counties with and without Women Count USA profiles, from the app's own data
const profileCounts = new Map<string, number>()
for (const city of data.cities) {
  const fips = geo.cityCounty[city.id]
  if (fips) profileCounts.set(fips, (profileCounts.get(fips) ?? 0) + city.caseCount)
}
const withProfiles = texas.features.find(area => (profileCounts.get(area.properties.fips) ?? 0) > 0)!
const withoutProfiles = texas.features.find(area => !profileCounts.has(area.properties.fips))!

// A small county file in the export's format for the profiled county, 2005–2024.
// Women are blank in 2020 (no ACS 1-year release), so the rolling rate must fill that year.
const COUNTY_HEADER = 'county_fips,state_fips,county_name,year,pop_total,pop_female,female_victims,female_victims_per_100k_women,poverty_rate,uninsured_rate_under65,pct_ba_plus_25'
const countyCsv = (fips: string, name: string) => [COUNTY_HEADER, ...Array.from({ length: 20 }, (_, index) => {
  const year = 2005 + index
  const women = year === 2020 ? '' : String(2_000_000 + index * 10_000)
  return `${fips},48,"${name}",${year},${year === 2020 ? '' : 4_000_000 + index * 20_000},${women},${40 + (index % 5)},,${15 + index / 10},${20 - index / 4},${28 + index / 5}`
})].join('\n')

/** Picks a county the way a reader can without the map: Individual Profiles > Choose a county. */
async function chooseCounty(page: Page, name: string) {
  await page.getByRole('button', { name: 'Individual Profiles', exact: true }).click()
  await page.getByRole('combobox', { name: 'Choose a county' }).fill(name)
  await page.getByRole('listbox', { name: 'County suggestions' }).getByText(name, { exact: true }).click()
}

const trendsArea = (page: Page) => page.getByRole('region', { name: 'Socioeconomic trend charts' })

test('county rates pool three years and fill the missing 2020 population', () => {
  const trends = parseTrends(csv)
  const county = parseCountyTrends(countyCsv('48201', 'Harris County')).get('48201')!
  expect(county.name).toBe('Harris County')
  const homicide = countySeries(county, trends.years, METRICS[0].key)
  expect(homicide.slice(0, 2)).toEqual([null, null])                         // needs three years of data
  const women = (year: number) => year === 2020 ? (2_140_000 + 2_160_000) / 2 : 2_000_000 + (year - 2005) * 10_000
  const victims = (year: number) => 40 + ((year - 2005) % 5)
  const window = [2019, 2020, 2021]
  const expected = window.reduce((sum, year) => sum + victims(year), 0) / window.reduce((sum, year) => sum + women(year), 0) * 100_000
  expect(homicide[trends.years.indexOf(2021)]).toBeCloseTo(expected, 10)
  expect(countySeries(county, trends.years, METRICS[1].key)[0]).toBeCloseTo(15, 10)
  expect(nationalSeries(trends, METRICS[1].key).at(-1)).toBeCloseTo(12.14807466937822, 10)
})

test('the country map opens on national trends, with the information toggle', async ({ page }) => {
  await page.goto('/')
  const area = trendsArea(page)
  await expect(page.getByRole('button', { name: 'Socioeconomic Trends' })).toHaveAttribute('aria-pressed', 'true')
  await expect(area.getByRole('heading', { name: 'U.S. trends (all states)' })).toBeVisible()
  await expect(area.locator('.socioeconomic')).toHaveAttribute('data-state-fips', 'US')
  await expect(area.locator('.trend-chart')).toHaveCount(4)
  await expect(area.locator('.trend-us-line, .trend-worse-area, .trend-better-area')).toHaveCount(0)
  const box = (await area.locator('.trend-chart svg').nth(1).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.4)
  await expect(page.locator('.trend-callout').first()).toHaveText(/^United States: [\d.]+(%)?$/)
  await page.getByRole('button', { name: 'Individual Profiles', exact: true }).click()
  await expect(page.getByText(/Select a state or zoom in over it/)).toBeVisible()
})

test('hovering one chart moves the guide and callouts to the same year on all four charts', async ({ page }) => {
  await page.goto('/?state=48')
  const area = trendsArea(page)
  await expect(area.locator('.trend-chart')).toHaveCount(4)
  const box = (await area.locator('.trend-chart svg').first().boundingBox())!
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4)
  const guides = area.locator('.trend-guide')
  await expect(guides).toHaveCount(4)
  expect(new Set(await guides.evaluateAll(lines => lines.map(line => line.getAttribute('x1')))).size).toBe(1)
  await expect(page.locator('.trend-callout')).toHaveCount(4)
  await expect(page.locator('.trend-callout').first()).toContainText(/^Texas: .+ vs US\)$/)
  await expect(page.locator('.trend-callout', { hasText: /^US/ })).toHaveCount(0)    // no US callout
})

test('a trend callout keeps its content width at either edge of a scrolled panel', async ({ page }) => {
  await page.goto('/?state=37')
  const area = trendsArea(page)
  const plot = area.locator('.trend-plot').nth(1)
  const tip = page.locator('.trend-callouts').nth(1)

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 760 })
    await plot.scrollIntoViewIfNeeded()
    const plotWidth = (await plot.boundingBox())!.width
    const widths = []
    for (const x of [7, plotWidth / 2, plotWidth - 7]) {
      await plot.hover({ position: { x, y: 24 } })
      await expect(tip).toBeVisible()
      await expect(tip).toHaveCSS('overflow-wrap', 'break-word')
      await expect(tip).toContainText('North Carolina:')
      const [callout, panel] = await Promise.all([tip.boundingBox(), area.boundingBox()])
      expect(callout!.x).toBeGreaterThanOrEqual(panel!.x)
      expect(callout!.x + callout!.width).toBeLessThanOrEqual(panel!.x + panel!.width)
      expect(callout!.y).toBeGreaterThanOrEqual(Math.max(0, panel!.y))
      expect(callout!.y + callout!.height).toBeLessThanOrEqual(Math.min(760, panel!.y + panel!.height))
      widths.push(callout!.width)
    }
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(20)
    expect(Math.min(...widths)).toBeGreaterThan(150)
  }
})

test('every chart takes its height from --trend-chart-height without stretching', async ({ page }) => {
  await page.goto('/?state=48')
  const plot = trendsArea(page).locator('.trend-plot').first()
  await expect(plot).toHaveCSS('height', '95px')
  await page.locator('.socioeconomic').evaluate(el => (el as HTMLElement).style.setProperty('--trend-chart-height', '140px'))
  await expect(plot).toHaveCSS('height', '140px')
  const svg = trendsArea(page).locator('.trend-chart svg').first()
  await expect(svg).toHaveAttribute('height', '140')           // viewBox follows the real size: no stretching
})

test('a county with profiles opens Individual Profiles', async ({ page }) => {
  await page.goto('/?state=48')
  await chooseCounty(page, withProfiles.properties.name)
  await expect(page.getByRole('button', { name: 'Individual Profiles', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('combobox', { name: 'Choose a city', exact: true })).toBeVisible()
})

test('a county without profiles stays on its socioeconomic trends, with a county line', async ({ page }) => {
  const { fips, name } = withoutProfiles.properties
  await page.route('**/data/socioeconomic/county_trends.csv', route =>
    route.fulfill({ body: countyCsv(fips, name), contentType: 'text/csv' }))
  await page.goto('/?state=48')
  await chooseCounty(page, name)
  await expect(page.getByRole('button', { name: 'Socioeconomic Trends' })).toHaveAttribute('aria-pressed', 'true')
  const area = trendsArea(page)
  await expect(area.locator('.socioeconomic')).toHaveAttribute('data-county-fips', fips)
  await expect(area.locator('.trend-county-line')).toHaveCount(4)
  const box = (await area.locator('.trend-chart svg').nth(1).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.4)
  await expect(page.locator('.trend-callout--county').first()).toContainText(`${name} (3-yr avg):`)
})

test('without a county file the county view keeps the state line and says so', async ({ page }) => {
  const { name } = withoutProfiles.properties
  await page.route('**/data/socioeconomic/county_trends.csv', route => route.fulfill({ status: 404 }))
  await page.goto('/?state=48')
  await chooseCounty(page, name)
  const area = trendsArea(page)
  await expect(area.getByText('County trends data is not included in this build yet.')).toBeVisible()
  await expect(area.locator('.trend-county-line')).toHaveCount(0)
  await expect(area.locator('.trend-state-line')).toHaveCount(4)
})
