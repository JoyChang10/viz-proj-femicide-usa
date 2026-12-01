import { expect, test, type Locator, type Page } from '@playwright/test'
import { countyAtFocus } from '../src/sections/map/lib/semanticZoom'
import type { AreaFeature } from '../src/shared/geography'
import { selectCounty } from './helpers'

function square(left: number, right: number, fips: string): AreaFeature {
  return { type: 'Feature', properties: { fips, name: fips, state_fips: '48', state_abb: 'TX', count: 1, observed_years: 1 },
    geometry: { type: 'Polygon', coordinates: [[[left, 0], [right, 0], [right, 2], [left, 2], [left, 0]]] } }
}

test('county focus must be contained by one unambiguous footprint', () => {
  const left = square(0, 2, '48001'), right = square(2, 4, '48003')
  expect(countyAtFocus([left, right], [[0.8, 0.8], [1, 1]])).toBe(left)
  expect(countyAtFocus([left, right], [[0.8, 0.8], [2.2, 1]])).toBeUndefined()
  expect(countyAtFocus([left, square(0, 2, '48005')], [[1, 1]])).toBeUndefined()
})

async function interior(path: Locator) {
  return path.evaluate(element => {
    const polygon = element as SVGPathElement
    const rectangle = polygon.getBoundingClientRect()
    const inverse = polygon.getScreenCTM()!.inverse()
    for (const yy of [0.55, 0.45, 0.65, 0.35]) for (const xx of [0.5, 0.4, 0.6, 0.7]) {
      const x = rectangle.left + rectangle.width * xx, y = rectangle.top + rectangle.height * yy
      if ([[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]].every(([dx, dy]) =>
        polygon.isPointInFill(new DOMPoint(x + dx, y + dy).matrixTransform(inverse)))) return { x, y }
    }
    throw new Error('No interior focus found.')
  })
}

async function zoomToward(page: Page, point: { x: number; y: number }, done: () => Promise<boolean>, count = 8) {
  await page.mouse.move(point.x, point.y)
  for (let attempt = 0; attempt < count; attempt++) {
    if (await done()) return
    await page.mouse.wheel(0, -135)
    await page.waitForTimeout(180)
  }
}

test('focused wheel zoom drills from the nation to a state, county, and single city', async ({ page }) => {
  await page.goto('/')
  const texas = page.locator('.national-overview [data-area-fips="48"]')
  await expect(texas).toHaveAttribute('data-rate', '2.56')
  const state = page.getByLabel('Explore a state or territory')
  const point = await interior(texas)
  await page.mouse.move(point.x, point.y)
  await page.mouse.wheel(0, -135)
  await expect(state).toHaveValue('')
  await zoomToward(page, point, async () => (await state.inputValue()) === '48')
  await expect(state).toHaveValue('48')
  await expect(page.getByRole('button', { name: 'Socioeconomic Trends' })).toHaveAttribute('aria-pressed', 'true')
  const taylor = page.locator('.county-count-marker[data-county-fips="48441"]')
  await expect(taylor).toBeVisible()
  const marker = (await taylor.boundingBox())!
  await zoomToward(page, { x: marker.x + marker.width / 2, y: marker.y + marker.height / 2 },
    () => page.getByRole('heading', { name: 'Taylor County', exact: true }).isVisible())
  await expect(page.getByRole('heading', { name: 'Taylor County', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Individual Profiles' })).toHaveAttribute('aria-pressed', 'true')
  const abilene = page.getByRole('button', { name: /Abilene, TX · 13 available victim profiles/ })
  await expect(abilene).toBeVisible()
  const location = (await abilene.boundingBox())!
  await zoomToward(page, { x: location.x + location.width / 2, y: location.y + location.height / 2 },
    () => page.locator('#city-title').isVisible())
  await expect(page.locator('#city-title')).toHaveText('Abilene, TX')
  await expect(page.locator('.victim-dot')).toHaveCount(13)
  // Let the wheel gesture settle before starting a separate zoom-out gesture.
  await page.waitForTimeout(500)
  for (let index = 0; index < 4 && await page.locator('#city-title').isVisible(); index++) {
    await page.getByRole('button', { name: 'Zoom out' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Taylor County', exact: true })).toBeVisible()
  await expect(page.locator('#city-title')).toHaveCount(0)
  await page.getByRole('button', { name: 'Reset Map' }).click()
  await expect(texas).toHaveAttribute('data-rate', '2.56')
})

test('zooming a county with multiple plausible city targets keeps its profiles selectable', async ({ page }) => {
  await page.goto('/?state=48')
  await selectCounty(page, '48201')
  const box = (await page.locator('.city-map').boundingBox())!
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await zoomToward(page, point, async () => false, 4)
  await expect(page.getByRole('heading', { name: 'Harris County', exact: true })).toBeVisible()
  await expect(page.locator('#city-title')).toHaveCount(0)
  await expect(page.locator('.single-city-marker').first()).toBeVisible()
})
