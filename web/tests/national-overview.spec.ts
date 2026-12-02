import { test, expect } from '@playwright/test'
import { selectCounty, selectCountyCity } from './helpers'
import { readFileSync } from 'node:fs'
import { geographicDisplayArea } from '../src/sections/map/lib/mapGeometry'
import { createRateScale, MISSING_RATE_COLOR, ZERO_RATE_COLOR, type StateRates } from '../src/sections/map/lib/stateRates'
import type { GeographyData } from '../src/shared/geography'
import type { DataIndex } from '../src/shared/types'

test.describe.configure({ timeout: 90_000 })

const geo = JSON.parse(readFileSync('public/data/shr/index.json', 'utf8')) as GeographyData
const data = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as DataIndex
const stateRates = JSON.parse(readFileSync('public/data/state-rates.json', 'utf8')) as StateRates

test('national rate shading and labels match the published 2024 dataset by FIPS', async ({ page }) => {
  const fips = geo.states.features.filter(area => Number(area.properties.fips) <= 56).map(area => area.properties.fips)
  expect(Object.keys(stateRates.rates).sort()).toEqual(fips.sort())
  expect(stateRates.year).toBe(2024)
  const values = Object.values(stateRates.rates)
  expect(values.every(rate => rate !== null && Number.isFinite(rate) && rate > 0)).toBe(true)
  const scale = createRateScale(values)
  expect([scale.min, scale.max]).toEqual([0.69, 5.14])

  await page.goto('/')
  const legend = page.getByLabel('State rate legend')
  await expect(legend).toContainText('2024')
  await expect(legend).toContainText('Female homicide victims per 100,000 women')
  await expect(legend.locator('.legend-values span')).toHaveText(['0.69', '5.14'])
  const overview = page.locator('.national-overview')
  const mapped = await overview.locator('path').evaluateAll(paths => paths.map(path => ({
    fips: path.getAttribute('data-area-fips'),
    rate: path.getAttribute('data-rate'),
    fill: path.getAttribute('fill'),
  })))
  expect(mapped).toHaveLength(51)
  for (const { fips, rate, fill } of mapped) {
    const expected = stateRates.rates[fips!]
    expect(rate).toBe(String(expected))
    expect(fill).toBe(scale.color(expected))
  }
  const ramp = await legend.locator('.color-ramp').evaluate(element => getComputedStyle(element).backgroundImage)
  expect(ramp).toContain('in srgb')
  for (const endpoint of [scale.min, scale.max]) {
    const fill = await overview.locator(`[data-rate="${endpoint}"]`).evaluate(element => getComputedStyle(element).fill)
    expect(ramp).toContain(fill)
  }
  await overview.locator('[data-area-fips="48"]').focus()
  await expect(page.getByRole('tooltip')).toHaveText('Texas · 2.56 female homicide victims per 100,000 women · 2024')
})

test('the national view retries rate requests and distinguishes zero from missing data', async ({ page }) => {
  let unavailable = true
  await page.route('**/data/state-rates.json', route => route.fulfill(unavailable ? { status: 503 } : {
    json: { ...stateRates, rates: { ...stateRates.rates, '48': 0, '53': null } },
  }))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('State rates could not be loaded.')
  unavailable = false
  await page.getByRole('button', { name: 'Retry rates' }).click()
  const texas = page.locator('.national-overview [data-area-fips="48"]')
  const washington = page.locator('.national-overview [data-area-fips="53"]')
  await expect(texas).toHaveAttribute('fill', ZERO_RATE_COLOR)
  await expect(texas).toHaveAttribute('aria-label', /0 female homicide victims/)
  await expect(washington).toHaveAttribute('fill', MISSING_RATE_COLOR)
  await expect(washington).toHaveAttribute('aria-label', /No rate data/)
  expect(await texas.evaluate(path => getComputedStyle(path).fill))
    .not.toBe(await washington.evaluate(path => getComputedStyle(path).fill))
})

test('the compact national legend stays outside the state map on desktop and mobile', async ({ page }) => {
  await page.goto('/')
  const legend = page.getByLabel('State rate legend')
  const map = page.locator('.national-overview')
  const washington = map.locator('[data-area-fips="53"]')
  await expect(legend).toContainText('2024')
  for (const [width, height] of [[1440, 960], [1280, 720], [390, 844], [320, 650]]) {
    await page.setViewportSize({ width, height })
    const [svgBox, legendBox, stateBox] = await Promise.all([
      map.locator('svg').boundingBox(), legend.boundingBox(), washington.boundingBox(),
    ])
    expect(legendBox!.width).toBeLessThanOrEqual(206)
    expect(legendBox!.y).toBeGreaterThanOrEqual(svgBox!.y + svgBox!.height - 1)
    expect(stateBox!.y + stateBox!.height).toBeLessThan(legendBox!.y)
  }
  await washington.click()
  await expect(page.locator('#area-title')).toHaveText('Washington')
})

test('national overview fits the 50 states and DC, stays fixed, and has interactive Alaska/Hawaii insets', async ({ page }) => {
  await page.goto('/')
  const overview = page.locator('.national-overview')
  await expect(overview).toBeVisible()
  await expect(page.getByLabel('State rate legend')).toContainText('2024')
  await expect(overview.locator('path[data-level=state]')).toHaveCount(51)
  await expect(page.locator('.leaflet-tile')).toHaveCount(0)
  const paths = await overview.locator('path').evaluateAll(nodes => nodes.map(n => n.getAttribute('d')))
  const box = (await overview.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, -600)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 30, { steps: 8 })
  await page.mouse.up()
  expect(await overview.locator('path').evaluateAll(nodes => nodes.map(n => n.getAttribute('d')))).toEqual(paths)
  // A drag that begins and ends on the same state must not become a click.
  const texas = (await overview.locator('[data-area-fips="48"]').boundingBox())!
  await page.mouse.move(texas.x + texas.width * 0.5, texas.y + texas.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(texas.x + texas.width * 0.5 + 15, texas.y + texas.height * 0.55 + 15, { steps: 5 })
  await page.mouse.up()
  await expect(overview).toBeVisible()
  for (const [fips, name] of [['02', 'Alaska'], ['15', 'Hawaii']]) {
    const area = overview.locator(`[data-area-fips="${fips}"]`)
    await expect(area).toBeVisible()
    await area.focus()
    await expect(page.getByRole('tooltip')).toContainText(name)
    await page.keyboard.press('Enter')
    await expect(page.locator('path[data-level=county]').first()).toBeVisible()
    await expect(page.locator('#area-title')).toHaveText(name)
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click()
    await expect(overview).toBeVisible()
  }
  await page.screenshot({ path: 'test-results/us-overview-desktop.png' })
})

test('Alaska and Hawaii retain real county/city locations and correct profiles', async ({ page }) => {
  for (const [state, county, label] of [['02', '02020', 'Anchorage, AK'], ['15', '15003', 'Honolulu, HI']]) {
    await page.goto('/')
    await page.getByLabel('Explore a state or territory').selectOption(state)
    await selectCounty(page, county)
    const city = data.cities.find(c => c.label === label)!
    await selectCountyCity(page, city.id)
    await expect(page.locator('.victim-dot')).toHaveCount(city.caseCount)
    const marker = page.locator(`.single-city-marker:has([data-city-id="${city.id}"])`)
    await expect(marker).toBeVisible()
    await page.locator('.victim-dot').first().click()
    const id = await page.getByTestId('victim-profile').getAttribute('data-case-id')
    const record = JSON.parse(readFileSync(`public/data/cities/${city.id}.json`, 'utf8')).cases.find((r: {id:string}) => r.id === id)
    await expect(page.locator('#profile-name')).toHaveText(record.name)
    await page.getByRole('button', { name: 'Back to city cases' }).click()
    await expect(page.locator('.victim-dot')).toHaveCount(city.caseCount)
    await page.getByRole('button', { name: 'Reset Map' }).click()
    await expect(page.locator('.national-overview')).toBeVisible()
  }
})

test('state navigation is bounded and zoom controls return to the overview', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Explore a state or territory').selectOption('48')
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  const map = page.locator('.city-map'), pane = page.locator('.leaflet-map-pane')
  const before = await pane.getAttribute('style'), box = (await map.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => pane.getAttribute('style')).not.toBe(before)
  for (let i = 0; i < 10 && await page.locator('.leaflet-control-zoom-out').count(); i++) {
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click()
  }
  await expect(page.locator('.national-overview')).toBeVisible()
})

test('insets remain visible on small screens and cyan scale stays continuous', async ({ page }) => {
  const scale = createRateScale(Object.values(stateRates.rates))
  expect(scale.color(scale.min)).toBe('color-mix(in srgb, var(--rate-low), var(--teal) 0%)')
  expect(scale.color(scale.max)).not.toBe(scale.color(scale.min))
  const alaska = geo.states.features.find(f => f.properties.fips === '02')!
  const original = JSON.stringify(alaska)
  const shifted = geographicDisplayArea(alaska)
  expect(JSON.stringify(alaska)).toBe(original)
  const numbers = JSON.stringify(shifted.geometry.coordinates)
  expect(numbers).toContain('-17')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const overview = page.locator('.national-overview')
  await expect(page.getByLabel('State rate legend')).toContainText('2024')
  const bounds = (await overview.boundingBox())!
  for (const fips of ['02', '15']) {
    const inset = overview.locator(`[data-area-fips="${fips}"]`)
    await expect(inset).toBeVisible()
    const box = (await inset.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(bounds.x)
    expect(box.y).toBeGreaterThanOrEqual(bounds.y)
    expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width)
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/us-overview-mobile.png', fullPage: true })
})
