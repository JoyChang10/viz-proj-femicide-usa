import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { City } from '../src/shared/types'
import type { GeographyData } from '../src/shared/geography'

const geo = JSON.parse(readFileSync('public/data/shr/index.json', 'utf8')) as GeographyData

export async function selectCounty(page: Page, fips: string) {
  const profiles = page.getByRole('button', { name: 'Individual Profiles', exact: true })
  if (await profiles.getAttribute('aria-pressed') === 'false') await profiles.click()
  const summary = page.getByText('County list', { exact: true })
  await expect(summary).toBeVisible()
  if (!await summary.locator('..').getAttribute('open').then(value => value !== null)) await summary.click()
  await page.getByLabel('Choose a county', { exact: true }).selectOption(fips)
}

export async function selectCountyCity(page: Page, id: string) {
  const summary = page.getByText('City list', { exact: true })
  await expect(summary).toBeVisible()
  if (!await summary.locator('..').getAttribute('open').then(value => value !== null)) await summary.click()
  await page.getByLabel('Choose a city', { exact: true }).selectOption(id)
}

export async function revealCityCounty(page: Page, city: City) {
  const fips = geo.cityCounty[city.id]
  if (!fips) throw new Error(`No validated county association for ${city.label}`)
  await page.getByRole('button', { name: 'Reset Map', exact: true }).click()
  await page.getByLabel('Explore a state or territory').selectOption(fips.slice(0, 2))
  await selectCounty(page, fips)
  await expect(page.getByText('City list', { exact: true })).toBeVisible()
}
export async function chooseCity(page: Page, city: City) {
  await revealCityCounty(page, city)
  await selectCountyCity(page, city.id)
}
