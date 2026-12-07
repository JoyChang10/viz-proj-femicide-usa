import { expect, test, type Page } from '@playwright/test'
import { selectCounty, selectCountyCity } from './helpers'
import { readFileSync } from 'node:fs'
import type { DataIndex } from '../src/shared/types'

async function expectStateFits(page: Page) {
  const map = page.locator('.state-frame .city-map')
  const outline = map.locator('.state-outline')
  const legend = page.locator('.state-frame .marker-key')
  await expect(outline).toBeVisible()
  await expect.poll(async () => {
    const m = (await map.boundingBox())!
    const o = (await outline.boundingBox())!
    const l = (await legend.boundingBox())!
    return o.x >= m.x + 12 && o.y >= m.y + 12 && o.x + o.width <= m.x + m.width - 12
      && o.y + o.height <= m.y + m.height - 12 && l.y >= m.y + m.height && l.x >= m.x && l.x < m.x + 20
  }).toBe(true)
}

test('state and national counts have a compact label and accessible definition', async ({ page }) => {
  await page.goto('/')
  const sidebar = page.getByRole('complementary', { name: 'Geographic statistics and individual profiles' })
  const info = sidebar.getByRole('button', { name: 'About reported victims' })
  const definition = sidebar.getByRole('tooltip')
  await expect(sidebar.getByText('Reported victims', { exact: true })).toBeVisible()
  await expect(sidebar.getByText('1976–2024', { exact: true })).toBeVisible()
  await expect(definition).toBeHidden()
  const sources = page.locator('.method-note details')
  await sources.locator('summary').click()
  await expect(sources).toContainText('FBI Supplementary Homicide Reports (1976–2024)')
  await expect(sources).toContainText('Women Count USA (1950s–2026)')
  await expect(sources).toContainText('selected documented cases available through city search')
  await expect(sources).toContainText('some cases may appear in both')
  await info.hover()
  await expect(definition).toContainText('FBI Supplementary Homicide Reports')
  await expect(definition).toContainText('50 U.S. states and Washington, D.C.')
  await expect(definition).toContainText('female homicide victim records with at least one recorded male offender')
  await expect(definition).toContainText('Counts do not account for population size or establish gender motivation.')
  await page.getByLabel('Explore a state').selectOption('48')
  await page.keyboard.press('Tab')
  await info.focus()
  await expect(definition).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(definition).toBeHidden()
})

test('panel switching keeps the map, state trend series, and open profile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/?state=48&analysis=socioeconomic-trends')
  const trendArea = page.getByRole('region', { name: 'Socioeconomic trend charts' })
  await expect(trendArea.getByRole('heading', { name: 'Statewide trends vs. U.S. average' })).toBeVisible()
  await expect(trendArea.locator('.socioeconomic')).toHaveAttribute('data-state-fips', '48')
  const firstChart = trendArea.getByRole('figure', { name: 'Female homicide rate', exact: true })
  await expect(firstChart).toBeInViewport({ ratio: 1 })
  const panel = (await page.locator('.explorer-sidebar').boundingBox())!
  const body = (await trendArea.boundingBox())!
  expect(body.height / panel.height).toBeGreaterThanOrEqual(0.77)
  await expect(page).toHaveURL(/\?state=48$/)
  await expect(page.getByRole('heading', { name: 'Victim Demographics' })).toBeVisible()
  const trends = page.getByRole('button', { name: 'Socioeconomic Trends' })
  const profiles = page.getByRole('button', { name: 'Individual Profiles', exact: true })
  const trace = page.locator('.trend-state-line').first()
  const original = await trace.getAttribute('d')
  await selectCounty(page, '48201')
  const data = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as DataIndex
  await selectCountyCity(page, data.cities.find(city => city.label === 'Houston, TX')!.id)
  await page.locator('.victim-dot').first().click()
  const record = page.getByTestId('victim-profile')
  const id = await record.getAttribute('data-case-id')
  const map = page.locator('.leaflet-map-pane')
  const position = await map.getAttribute('style')
  await trends.click()
  await expect(trends).toHaveAttribute('aria-pressed', 'true')
  await expect(record).toBeHidden()
  await expect(trace).toHaveAttribute('d', original!)
  await page.keyboard.press('Escape')
  await profiles.click()
  await expect(record).toHaveAttribute('data-case-id', id!)
  await expect(record).toBeVisible()
  await expect(map).toHaveAttribute('style', position!)
  await page.getByLabel('Explore a state').selectOption('53')
  await expect(trends).toHaveAttribute('aria-pressed', 'true')
  await expect(trendArea.locator('.socioeconomic')).toHaveAttribute('data-state-fips', '53')
  await expect(page.getByRole('heading', { name: 'Washington', exact: true })).toBeVisible()
  await expect(trace).not.toHaveAttribute('d', original!)
  await expect(record).toHaveCount(0)
})

test('state fits after resizing and restores detailed tiles for county and city exploration', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 768 })
  await page.goto('/')
  const stateSelect = page.getByLabel('Explore a state')
  await stateSelect.selectOption('48')
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await expectStateFits(page)
  await expect(page.locator('.leaflet-tile')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Information view' })).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 390, height: 844 })
  await expectStateFits(page)
  await stateSelect.selectOption('02')
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await expectStateFits(page)
  await stateSelect.selectOption('15')
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await expectStateFits(page)
  await selectCounty(page, '15003')
  await expect(page.locator('.leaflet-tile').first()).toBeAttached()
  await expect(page.locator('.single-city-marker,.case-cluster-marker').first()).toBeVisible()
  await page.getByRole('navigation', { name: 'Map navigation' }).getByRole('button', { name: 'Hawaii', exact: true }).click()
  await expect(page.locator('.leaflet-tile')).toHaveCount(0)
  await expectStateFits(page)
})
