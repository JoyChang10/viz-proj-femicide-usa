import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { DataIndex } from '../src/shared/types'

const data = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as DataIndex

test('main controls search existing profile cities and navigate states', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Femicide in the U.S.')
  await expect(page.locator('.site-intro')).toHaveText('Exploring femicide in the United States through national homicide records and individually documented cases spanning the 1950s to 2026.')
  await expect(page.getByTestId('shr-count')).toHaveText('131,668')
  const state = page.getByLabel('Explore a state or territory')
  const city = page.getByLabel('Find victim profiles by city', { exact: true })
  const toolbar = page.getByRole('group', { name: 'Map exploration controls' })
  const reset = toolbar.getByRole('button', { name: 'Reset Map' })
  await expect(city).toHaveAttribute('placeholder', 'Find victim profiles by city')
  await expect(page.locator('.site-header').getByRole('button', { name: 'Reset Map' })).toHaveCount(0)
  await state.focus()
  await expect(toolbar.getByRole('tooltip')).toHaveText('Explore socioeconomic trends and individual victim profiles.')
  await page.keyboard.press('Escape')
  await expect(toolbar.getByRole('tooltip')).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(city).toBeFocused()
  await expect(toolbar.getByRole('tooltip')).toHaveText('Go directly to documented cases in a city.')
  await page.keyboard.press('Tab')
  await expect(reset).toBeFocused()
  expect(await page.locator('datalist option').evaluateAll(options => options.map(o => (o as HTMLOptionElement).value))).toEqual(data.cities.map(c => c.label))
  const a = (await state.boundingBox())!, b = (await city.boundingBox())!, c = (await reset.boundingBox())!, map = (await page.locator('.city-map').boundingBox())!
  expect(a.y).toBe(b.y)
  expect(a.y).toBe(c.y)
  expect(b.x).toBeGreaterThan(a.x + a.width)
  expect(c.x).toBeGreaterThan(b.x + b.width)
  expect(a.y + a.height).toBeLessThan(map.y)
  for (const control of [a, b, c]) {
    expect(control.height).toBeGreaterThanOrEqual(36)
    expect(control.height).toBeLessThanOrEqual(40)
  }
  await state.selectOption('48')
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await city.fill('Houston, TX')
  await expect(page.locator('#city-title')).toHaveText('Houston, TX')
  await expect(page.locator('.victim-dot')).toHaveCount(243)
  await page.locator('.victim-dot').first().click()
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await page.getByRole('button', { name: 'Back to city cases' }).click()
  await expect(page.locator('.victim-dot')).toHaveCount(243)
  await state.selectOption('53')
  await expect(page.locator('#area-title')).toHaveText('Washington')
  await expect(city).toHaveValue('')
  await expect(page.locator('.method-note input,.method-note select')).toHaveCount(0)
  await expect(page.locator('.site-header')).not.toContainText('131,668')
})

test('controls stack on mobile and the search keeps the existing single-profile behavior', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const state = page.getByLabel('Explore a state or territory')
  const city = page.getByLabel('Find victim profiles by city', { exact: true })
  await expect(city).toBeVisible()
  const a = (await state.boundingBox())!, b = (await city.boundingBox())!
  expect(a.x).toBe(b.x)
  expect(b.y).toBeGreaterThan(a.y + a.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await state.selectOption('16')
  await expect(page.locator('#area-title')).toHaveText('Idaho')
  const map = (await page.locator('.map-frame').boundingBox())!
  const sidebar = (await page.locator('.explorer-sidebar').boundingBox())!
  expect(sidebar.y).toBeGreaterThanOrEqual(map.y + map.height)
  expect(sidebar.width).toBeCloseTo(map.width)
  await expect(page.getByRole('button', { name: 'Socioeconomic Trends' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Victim Demographics' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await city.fill('Aberdeen, ID')
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await page.getByRole('button', { name: 'Close victim profile' }).click()
  await page.getByRole('button', { name: 'Reset Map' }).click()
  await expect(city).toHaveValue('')
  await expect(state).toHaveValue('')
  await page.screenshot({ path: 'test-results/main-controls-mobile.png', fullPage: true })
  await page.setViewportSize({ width: 320, height: 740 })
  const narrowSearch = (await city.boundingBox())!
  const narrowReset = (await page.getByRole('button', { name: 'Reset Map' }).boundingBox())!
  expect(narrowSearch.width).toBeGreaterThanOrEqual(240)
  expect(narrowReset.y).toBeGreaterThan(narrowSearch.y + narrowSearch.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
