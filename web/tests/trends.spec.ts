import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { METRICS, metricSeries, parseTrends } from '../src/sections/socioeconomic/trendsData'
import { comparisonShading } from '../src/sections/socioeconomic/TrendChart'

const csv = readFileSync('public/data/socioeconomic/state_trends.csv', 'utf8')
const [homicide, poverty, uninsured, education] = METRICS

test('trends reproduce the Streamlit export and denominators', () => {
  const data = parseTrends(csv)
  expect(data.states.size).toBe(51)
  expect(data.years).toEqual(Array.from({ length: 20 }, (_, index) => 2005 + index))
  const expected = [
    [homicide, 2.56, 2.1426917369188327],
    [poverty, 13.4, 12.14807466937822],
    [uninsured, 19.1, 9.765363807946128],
    [education, 35.163830573798585, 36.80721012310331],
  ] as const
  for (const [metric, state, national] of expected) {
    const latest = metricSeries(data, '48', metric.key).at(-1)!
    expect(latest.year).toBe(2024)
    expect(latest.state).toBeCloseTo(state, 10)
    expect(latest.national).toBeCloseTo(national, 10)
  }
  expect(metricSeries(data, '48', uninsured.key)[0]).toEqual({ year: 2005, state: null, national: null })
  expect(metricSeries(data, '12', homicide.key)[0].state).toBeNull()
})

test('comparison shading splits crossings and omits gaps', () => {
  const values = [{ year: 2005, state: 4, national: 2 }, { year: 2006, state: 1, national: 3 },
    { year: 2007, state: null, national: 2 }, { year: 2008, state: 2, national: 3 }]
  const polygons = comparisonShading(values, true)
  expect(polygons.map(polygon => polygon.worse)).toEqual([true, false])
  expect(polygons.every(polygon => polygon.points.some(point => point[0] === 2005.5 && point[1] === 2.5))).toBe(true)
  expect(comparisonShading(values, false).map(polygon => polygon.worse)).toEqual([false, true])
})

test('trends handle loading, retry, keyboard years, and geographic coverage', async ({ page }) => {
  let release!: () => void
  const first = new Promise<void>(resolve => { release = resolve })
  let unavailable = true
  await page.route('**/data/socioeconomic/state_trends.csv', async route => {
    if (unavailable) {
      await first
      await route.fulfill({ status: 503 })
    } else await route.fulfill({ body: csv, contentType: 'text/csv' })
  })
  await page.goto('/')
  await expect(page.locator('.socioeconomic')).toHaveAttribute('data-state-fips', 'US')   // national trends by default
  const selector = page.getByLabel('Explore a state')
  await selector.selectOption('48')
  await expect(page.getByText('Loading socioeconomic trends…')).toBeVisible()
  release()
  await expect(page.getByText('Socioeconomic trends could not be loaded.')).toBeVisible()
  unavailable = false
  await page.getByRole('button', { name: 'Retry trends' }).click()
  await expect(page.locator('.trend-chart')).toHaveCount(4)
  await expect(page.locator('.trend-chart .trend-gap')).toHaveCount(1)
  const uninsuredChart = page.getByRole('figure', { name: uninsured.title })
  await uninsuredChart.getByRole('img').focus()
  await page.keyboard.press('Home')
  await expect(uninsuredChart.getByRole('status')).toHaveText('2005 · Texas No data · US No data')
  await page.keyboard.press('End')
  await expect(uninsuredChart.getByRole('status')).toContainText('2024 · Texas 19.1% · US 9.8%')
  await selector.selectOption('12')
  await expect(page.getByText(/Florida’s FBI data is sparse/)).toBeAttached()
  await page.goto('/?state=66')
  await expect(page.getByTestId('shr-count')).toHaveText('No reported data')
  await expect(page.getByText('No trends data is available for Guam in this export.')).toBeVisible()
  await expect(page.locator('.trend-chart')).toHaveCount(0)
})
