import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { City, DataIndex } from '../src/shared/types'
import type { Areas, GeographyData } from '../src/shared/geography'

const geo = JSON.parse(readFileSync('public/data/shr/index.json', 'utf8')) as GeographyData
const data = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as DataIndex

export async function selectCounty(page: Page, fips: string) {
  const profiles = page.getByRole('button', { name: 'Individual Profiles', exact: true })
  if (await profiles.getAttribute('aria-pressed') === 'false') await profiles.click()
  const counties = JSON.parse(readFileSync(`public/data/shr/counties/${fips.slice(0, 2)}.geojson`, 'utf8')) as Areas
  const county = counties.features.find(area => area.properties.fips === fips)!
  const selector = page.getByRole('combobox', { name: 'Choose a county' })
  await selector.fill(county.properties.name)
  await page.getByRole('listbox', { name: 'County suggestions' })
    .getByText(county.properties.name, { exact: true }).click()
}

export async function selectCountyCity(page: Page, id: string) {
  await page.getByLabel('Find victim profiles by city', { exact: true }).fill(data.cities.find(city => city.id === id)!.label)
}

export async function revealCityCounty(page: Page, city: City) {
  const fips = geo.cityCounty[city.id]
  if (!fips) throw new Error(`No validated county association for ${city.label}`)
  await page.getByRole('button', { name: 'Reset Map', exact: true }).click()
  await page.getByLabel('Explore a state or territory').selectOption(fips.slice(0, 2))
  await selectCounty(page, fips)
  await expect(page.getByText('Select a gold pin on the map to explore individual stories.')).toBeVisible()
}
export async function chooseCity(page: Page, city: City) {
  await revealCityCounty(page, city)
  await selectCountyCity(page, city.id)
}
