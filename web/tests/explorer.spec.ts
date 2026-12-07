import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { chooseCity, selectCounty, selectCountyCity } from './helpers'
import type { GeographyData, Areas } from '../src/shared/geography'
import type { DataIndex, VictimCase } from '../src/shared/types'
const geo = JSON.parse(readFileSync('public/data/shr/index.json', 'utf8')) as GeographyData
const data = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as DataIndex
const houston = data.cities.find(c => c.label === 'Houston, TX')!
const houstonCases = JSON.parse(readFileSync(`public/data/cities/${houston.id}.json`, 'utf8')).cases as VictimCase[]
const texas = JSON.parse(readFileSync('public/data/shr/counties/48.geojson', 'utf8')) as Areas

test('county bubbles and the national count retain SHR totals', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('path[data-level=state]')).toHaveCount(geo.states.features.filter(f => Number(f.properties.fips) <= 56).length)
  await expect(page.locator('.single-city-marker,.case-cluster-marker')).toHaveCount(0)
  const tx = geo.states.features.find(f => f.properties.fips === '48')!
  const sidebar = page.getByRole('complementary', { name: 'Geographic statistics and individual profiles' })
  const map = page.locator('.map-frame')
  const trends = sidebar.getByRole('button', { name: 'Socioeconomic Trends' })
  const profiles = sidebar.getByRole('button', { name: 'Individual Profiles', exact: true })
  await expect(sidebar.getByTestId('shr-count')).toHaveText(geo.metadata.count.toLocaleString('en-US'))
  await expect(sidebar.getByRole('heading', { name: 'National victim count' })).toBeVisible()
  await expect(sidebar.getByText('1976–2024', { exact: true })).toBeVisible()
  // The country map opens on national socioeconomic trends; the exploration note is under Individual Profiles
  await expect(trends).toHaveAttribute('aria-pressed', 'true')
  await expect(sidebar.getByRole('heading', { name: 'U.S. trends (all states)' })).toBeVisible()
  await profiles.click()
  await expect(sidebar.getByText(/Select a state or zoom in over it/)).toBeVisible()
  await trends.click()
  expect((await map.boundingBox())!.width / (await sidebar.boundingBox())!.width).toBeCloseTo(58 / 42, 1)
  await page.locator('[data-area-fips="48"]').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#area-title')).toHaveText('Texas')
  await expect(sidebar.getByTestId('shr-count')).toHaveText(tx.properties.count!.toLocaleString('en-US'))
  await expect(trends).toHaveAttribute('aria-pressed', 'true')
  expect((await map.boundingBox())!.width / (await sidebar.boundingBox())!.width).toBeCloseTo(58 / 42, 1)
  await expect(trends).toBeEnabled()
  await expect(profiles).toBeEnabled()
  const firstTopic = (await trends.boundingBox())!
  const secondTopic = (await profiles.boundingBox())!
  expect(firstTopic.width).toBeCloseTo(secondTopic.width, 1)
  expect(firstTopic.y).toBeCloseTo(secondTopic.y, 1)
  await expect(page.locator('path[data-level=county]')).toHaveCount(texas.features.length)
  const harris = texas.features.find(f => f.properties.fips === '48201')!
  const linked = data.cities.filter(c => geo.cityCounty[c.id] === '48201')
  const profileTotal = linked.reduce((sum, city) => sum + city.caseCount, 0).toLocaleString('en-US')
  await expect(page.locator('.marker-key')).toContainText('FBI reported victims')
  await expect(page.locator('.choropleth-legend')).toHaveCount(0)
  const marker = page.locator('.county-count-marker[data-county-fips="48201"]')
  await expect(marker).toHaveText(harris.properties.count!.toLocaleString('en-US'))
  await expect(marker.locator('.county-profile-badge')).toBeVisible()
  const bubbles = await page.locator('.county-count-marker').evaluateAll(nodes =>
    nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect()
      return { fips: (node as HTMLElement).dataset.countyFips, x: x + width / 2, y: y + height / 2, radius: width / 2 }
    }))
  expect(bubbles.length).toBeLessThan(texas.features.length)
  for (const [index, first] of bubbles.entries()) {
    for (const next of bubbles.slice(index + 1)) {
      expect(Math.hypot(first.x - next.x, first.y - next.y)).toBeGreaterThanOrEqual(first.radius + next.radius)
    }
  }
  const hidden = texas.features.find(area => !bubbles.some(bubble => bubble.fips === area.properties.fips))!
  await expect(page.locator(`path[data-area-fips="${hidden.properties.fips}"]`)).toHaveAttribute('fill', 'var(--map-land)')
  await expect(page.getByLabel('Choose a county', { exact: true })).toBeHidden()
  await profiles.click()
  const countySearch = page.getByRole('combobox', { name: 'Choose a county' })
  await countySearch.fill(hidden.properties.name)
  await expect(page.getByRole('listbox', { name: 'County suggestions' }).getByText(hidden.properties.name, { exact: true })).toBeVisible()
  await countySearch.press('Escape')
  await marker.focus()
  await expect(page.locator('.leaflet-tooltip')).toContainText('reported victims')
  await expect(page.locator('.leaflet-tooltip')).toContainText(`${profileTotal} available victim profiles`)
  await page.keyboard.press('Enter')
  await expect(profiles).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('shr-count')).toHaveText(harris.properties.count!.toLocaleString('en-US'))
  await expect(page.getByTestId('profile-count')).toHaveText(profileTotal)
  await expect(sidebar.getByRole('combobox', { name: 'Choose a city', exact: true })).toBeVisible()
  await expect(sidebar.getByRole('button', { name: 'About available victim profiles' }))
    .toHaveAccessibleDescription(/County coverage: 14 cities\./)
  await expect(sidebar.getByRole('button', { name: 'About reported victims' }))
    .toHaveAccessibleDescription(/1976–2024/)
  await expect(sidebar.locator('.county-metrics .count-years')).toHaveCount(0)
  await expect(page.locator('[data-area-fips="48201"]')).toHaveAttribute('fill', 'var(--gold)')
  await expect(page.locator('[data-area-fips="48201"]')).toHaveAttribute('fill-opacity', '0.13')
  await expect(page.locator('[data-area-fips="48201"]')).toHaveAttribute('stroke', 'var(--selected-gold)')
  await expect(marker).toHaveCount(0)
  await expect(page.locator('.county-count-marker').first()).toBeVisible()
  await expect(page.locator('.choropleth-legend')).toHaveCount(0)
  await expect(page.locator('.marker-key')).toContainText('Available victim profiles')
  await selectCountyCity(page, houston.id)
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
  await page.getByRole('button',{name:'Close city cases'}).click()
  await page.locator(`.single-city-marker:has([data-city-id="${houston.id}"])`).click()
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
  await page.getByRole('navigation', { name: 'Map navigation' }).getByRole('button', { name: 'Texas', exact: true }).click()
  await expect(sidebar.getByRole('heading', { name: 'Texas', exact: true })).toBeVisible()
  await expect(trends).toBeVisible()
  await expect(page.locator('.single-city-marker,.case-cluster-marker')).toHaveCount(0)
  await page.getByRole('button',{name:'All States',exact:true}).click()
  await expect(page.getByLabel('State rate legend')).toContainText('2024')
  await expect(trends).toHaveAttribute('aria-pressed', 'true')                 // back to national trends
  await expect(sidebar.getByRole('heading', { name: 'U.S. trends (all states)' })).toBeVisible()
  await expect(page.locator('path[data-level=state]')).toHaveCount(geo.states.features.filter(f => Number(f.properties.fips) <= 56).length)
})

test('county tooltips and the selected summary distinguish FBI counts from profile availability', async ({ page }) => {
  await page.goto('/?state=53')
  const chelan = page.locator('path[data-area-fips="53007"]')
  const tooltip = page.locator('.leaflet-tooltip')
  const sidebar = page.getByRole('complementary', { name: 'Geographic statistics and individual profiles' })
  await chelan.focus()
  await expect(chelan).toHaveAccessibleName(/Chelan County.*27 reported victims.*1 available victim profile$/)
  await expect(tooltip).toContainText('Chelan County')
  await expect(tooltip).toContainText('27 reported victims')
  await expect(tooltip).toContainText('1 available victim profile')
  const tip = (await tooltip.boundingBox())!
  expect(tip.width).toBeGreaterThan(tip.height)
  await page.keyboard.press('Enter')
  await expect(sidebar.getByTestId('shr-count')).toHaveText('27')
  await expect(sidebar.getByTestId('profile-count')).toHaveText('1')
  const definition = sidebar.getByRole('button', { name: 'About available victim profiles' })
  await definition.focus()
  await definition.press('Enter')
  await expect(definition).toHaveAccessibleDescription(/Explore individual stories from a separate collection of documented cases.*Women Count USA.*1950s–2026.*have not been individually matched/)
  await expect(definition).toHaveAccessibleDescription(/County coverage: 1 city\./)
  await page.keyboard.press('Escape')
  await expect(page.locator('.marker-key')).toContainText('FBI reported victims')
  await expect(page.locator('.marker-key')).toContainText('Available victim profiles')
  await page.getByRole('button', { name: /Wenatchee, WA · 1 available victim profile/ }).click()
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await sidebar.getByRole('button', { name: 'Socioeconomic Trends' }).click()
  await expect(sidebar.getByRole('heading', { name: 'Chelan County' })).toBeVisible()
  await expect(sidebar.getByTestId('profile-count')).toHaveText('1')
  await expect(sidebar.locator('.socioeconomic')).toHaveAttribute('data-state-fips', '53')
  await sidebar.getByRole('button', { name: 'Individual Profiles', exact: true }).click()
  await expect(page.getByTestId('victim-profile')).toBeVisible()
})

test('the county city selector stays local and shares the map and profile selection', async ({ page }) => {
  await page.goto('/?state=48')
  const local = page.getByRole('combobox', { name: 'Choose a city' })
  const global = page.getByRole('combobox', { name: 'Find victim profiles by city' })
  const navigation = page.getByRole('navigation', { name: 'Map navigation' })
  const suggestions = page.getByRole('listbox', { name: 'City suggestions in this county' })
  const pin = page.locator(`.single-city-marker:has([data-city-id="${houston.id}"])`)
  await expect(local).toHaveCount(0)
  await selectCounty(page, '48201')
  await page.getByRole('button', { name: 'Socioeconomic Trends', exact: true }).click()
  await expect(local).toHaveCount(0)
  await page.getByRole('button', { name: 'Individual Profiles', exact: true }).click()
  await expect(local).toBeVisible()
  await local.fill('Seattle')
  await expect(suggestions.getByRole('option')).toHaveCount(0)
  await expect(page.getByText('No matches.')).toBeVisible()
  await local.fill('Houston')
  await suggestions.getByRole('option', { name: 'Houston, TX', exact: true }).click()
  await expect(page.locator('#city-title')).toHaveText('Houston, TX')
  await expect(local).toHaveCount(0)
  await expect(global).toHaveValue('Houston, TX')
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
  await expect(pin).toHaveClass(/is-selected/)
  const mapFrame = page.locator('.city-map')
  const markerPosition = () => pin.evaluate(marker => {
    const bounds = marker.getBoundingClientRect()
    const map = marker.closest('.city-map')!.getBoundingClientRect()
    return [bounds.left - map.left, bounds.top - map.top]
  })
  const expectedPosition = await markerPosition()
  const expectedTile = await mapFrame.locator('.leaflet-tile').first().getAttribute('src')

  await navigation.getByRole('button', { name: 'Harris County', exact: true }).click()
  await expect(local).toHaveValue('')
  await expect(global).toHaveValue('')
  await pin.click()
  await expect(global).toHaveValue('Houston, TX')
  await expect(local).toHaveCount(0)
  await expect.poll(markerPosition).toEqual(expectedPosition)
  await expect(mapFrame.locator('.leaflet-tile').first()).toHaveAttribute('src', expectedTile!)

  await page.getByLabel('Explore a state').selectOption('53')
  await selectCounty(page, '53007')
  await local.focus()
  await expect(suggestions.getByRole('option')).toHaveText('Wenatchee, WA')
  await local.press('ArrowDown')
  await local.press('Enter')
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await expect(global).toHaveValue('Wenatchee, WA')
  await page.getByRole('button', { name: 'Close victim profile' }).click()
  await expect(local).toHaveValue('')
  await global.fill('Wenatchee, WA')
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await expect(local).toHaveCount(0)

  await page.getByLabel('Explore a state').selectOption('48')
  await selectCounty(page, '48009')
  await page.getByRole('button', { name: 'Individual Profiles', exact: true }).click()
  await expect(page.locator('#area-title')).toHaveText('Archer County')
  await expect(page.getByText('No individual profiles available.')).toBeVisible()
  await expect(local).toHaveCount(0)
  await expect(global).toBeVisible()
})

test('county profile badges signal availability while keeping a single geographic action', async ({ page }) => {
  await page.goto('/?state=53')
  const marker = page.locator('.county-count-marker[data-county-fips="53033"]')
  const badge = marker.locator('.county-profile-badge')
  const king = (JSON.parse(readFileSync('public/data/shr/counties/53.geojson', 'utf8')) as Areas)
    .features.find(area => area.id === '53033')!
  const profileTotal = data.cities.filter(city => geo.cityCounty[city.id] === '53033')
    .reduce((sum, city) => sum + city.caseCount, 0)
  await expect(marker).toHaveText(king.properties.count!.toLocaleString('en-US'))
  await expect(marker).toHaveClass(/county-symbol--with-profiles/)
  await expect(badge).toBeVisible()
  await expect(marker.getByRole('button')).toHaveCount(0)
  const plain = page.locator('.county-count-marker:not(.county-symbol--with-profiles, .missing-symbol)').first()
  const legend = page.getByRole('group', { name: 'Map legend' })
  const legendSymbols = legend.locator('.county-symbol:not(.missing-symbol)')
  await expect(legendSymbols).toHaveCount(2)
  for (const bubble of [marker, plain, ...await legendSymbols.all()]) {
    await expect(bubble).toHaveCSS('background-color', 'rgb(82, 171, 180)')
    await expect(bubble).toHaveCSS('border-top-color', 'color(srgb 0.248627 0.489451 0.513804)')
    await expect(bubble).toHaveCSS('border-top-width', '1px')
    await expect(bubble).toHaveCSS('font-size', '10px')
    await expect(bubble).toHaveCSS('font-weight', '700')
  }
  for (const bubble of [marker, plain]) {
    await expect(bubble).toHaveCSS('width', '32px')
  }
  for (const symbol of await legendSymbols.all()) {
    await expect(symbol).toHaveCSS('width', '14px')
  }
  const tooltip = page.locator('.leaflet-tooltip')
  for (const target of [marker, badge]) {
    await target.hover()
    await expect(tooltip).toContainText('King County')
    await expect(tooltip).toContainText('Click to explore this county.')
    await expect(tooltip).toContainText(`${profileTotal.toLocaleString('en-US')} available victim profiles`)
    await expect(tooltip.locator('.county-profile-badge')).toBeVisible()
    const tip = (await tooltip.boundingBox())!
    const indicator = (await badge.boundingBox())!
    expect(tip.y + tip.height).toBeLessThan(indicator.y)
  }
  await expect(legend).toContainText('County with Women Count USA profiles')
  await expect(legend).toContainText('collect their data independently. Their records may overlap.')
  const bounds = (await page.locator('.city-map').boundingBox())!
  expect((await legend.boundingBox())!.y).toBeGreaterThanOrEqual(bounds.y + bounds.height - 1)
  const plainFips = await plain.getAttribute('data-county-fips')
  expect(Object.values(geo.cityCounty)).not.toContain(plainFips)
  await expect(plain.locator('.county-profile-badge')).toHaveCount(0)
  await badge.click()
  await expect(page.locator('#area-title')).toHaveText('King County')
  await expect(marker).toHaveCount(0)
  await expect(page.locator('.single-city-marker,.case-cluster-marker').first()).toBeVisible()
})

test('county tooltips move below top-edge markers and stay inside the map', async ({ page }) => {
  await page.goto('/?state=48')
  const map = page.locator('.city-map')
  const markers = map.locator('.county-count-marker')
  await expect(markers.first()).toBeVisible()
  const topFips = await markers.evaluateAll(elements =>
    elements.reduce((top, element) => element.getBoundingClientRect().top < top.getBoundingClientRect().top
      ? element : top).getAttribute('data-county-fips'))
  const marker = map.locator(`[data-county-fips="${topFips}"]`)
  await marker.hover()
  const tooltip = map.locator('.county-marker-tooltip')
  await expect(tooltip).toBeVisible()
  const [tip, bubble, bounds] = await Promise.all([tooltip.boundingBox(), marker.boundingBox(), map.boundingBox()])
  expect(tip!.y).toBeGreaterThan(bubble!.y + bubble!.height)
  expect(tip!.x).toBeGreaterThanOrEqual(bounds!.x)
  expect(tip!.x + tip!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width)
})

test('panning and zooming preserve the selected summary until a nearby county is chosen', async ({ page }) => {
  await page.goto('/?state=48')
  await selectCounty(page, '48201')
  const map = page.locator('.city-map')
  const box = (await map.boundingBox())!
  const county = page.locator('#area-title')
  const count = page.getByTestId('shr-count')
  const profiles = page.getByTestId('profile-count')
  await expect(county).toHaveText('Harris County')
  await expect(count).toHaveText('2,990')
  await expect(profiles).toHaveText('278')
  const pane = map.locator('.leaflet-map-pane')
  const initialPosition = await pane.getAttribute('style')
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.38, box.y + box.height * 0.48, { steps: 8 })
  await page.mouse.up()
  await expect(pane).not.toHaveAttribute('style', initialPosition ?? '')
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await expect(county).toHaveText('Harris County')
  await expect(count).toHaveText('2,990')
  await expect(profiles).toHaveText('278')
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click()
  await expect(county).toHaveText('Harris County')
  await expect(count).toHaveText('2,990')
  await expect(profiles).toHaveText('278')
  await page.locator('.county-count-marker[data-county-fips="48157"]').click()
  await expect(county).toHaveText('Fort Bend County')
  await expect(count).toHaveText('156')
  await expect(profiles).toHaveText('17')
  await expect(page.locator('path[data-area-fips="48157"]')).toHaveAttribute('stroke', 'var(--selected-gold)')
  const displayedPinIds = await page.locator('.single-city-marker [data-city-id]').evaluateAll(nodes =>
    nodes.map(node => (node as HTMLElement).dataset.cityId!))
  expect(displayedPinIds.length).toBeGreaterThan(0)
  expect(displayedPinIds.every(id => geo.cityCounty[id] === '48157')).toBe(true)
})

test('city search restores the linked county after delayed boundaries without moving the city pin', async ({ page }) => {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/shr/counties/48.geojson', async route => {
    await pending
    await route.continue()
  })
  await page.goto('/')
  await page.getByLabel('Find victim profiles by city', { exact: true }).fill(houston.label)
  await expect(page.locator('#city-title')).toHaveText(houston.label)
  await expect(page.getByText('Loading counties…')).toBeVisible()
  const marker = page.locator(`.single-city-marker:has([data-city-id="${houston.id}"])`)
  await expect(marker).toBeVisible()
  const before = await marker.boundingBox()
  release()
  await expect(page.locator('#area-title')).toHaveText('Harris County')
  await expect(page.getByTestId('shr-count')).toHaveText('2,990')
  await expect(page.getByTestId('profile-count')).toHaveText('278')
  await expect.poll(() => marker.boundingBox()).toEqual(before)
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
})

test('missing and zero county counts remain distinct without quantitative fills', async ({ page }) => {
  let missing: {state:string;fips:string}|undefined, zero: {state:string;fips:string}|undefined
  for (const state of geo.states.features) {
    const counties = JSON.parse(readFileSync(`public/data/shr/counties/${state.id}.geojson`, 'utf8')) as Areas
    const a=counties.features.find(f=>f.properties.count===null), b=counties.features.find(f=>f.properties.count===0)
    if(a&&!missing) missing={state:String(state.id),fips:String(a.id)}
    if(b&&!zero) zero={state:String(state.id),fips:String(b.id)}
  }
  expect(missing).toBeDefined();expect(zero).toBeDefined()
  for(const [area,count,label] of [[missing!,'missing','No reported data'],[zero!,'0','0']] as const){
    await page.goto('/')
    await page.getByLabel('Explore a state').selectOption(area.state)
    await selectCounty(page, area.fips)
    const boundary = page.locator(`[data-area-fips="${area.fips}"]`)
    await expect(boundary).toHaveAttribute('fill','var(--gold)')
    await expect(boundary).toHaveAttribute('data-count',count)
    await expect(page.getByTestId('shr-count')).toHaveText(label)
    if (count === 'missing') await expect(page.getByLabel('Map legend').getByText('No data')).toBeVisible()
  }
  await page.goto('/?state=01')
  await selectCounty(page, '01009')
  await expect(page.locator('#area-title')).toHaveText('Blount County')
  await expect(page.getByTestId('shr-count')).toHaveText('10')
  await expect(page.getByTestId('profile-count')).toHaveText('0')
  // A county without profiles stays on its socioeconomic trends
  await expect(page.getByRole('button', { name: 'Socioeconomic Trends' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Individual Profiles', exact: true }).click()
  await expect(page.getByText('No individual profiles available.')).toBeVisible()
  await expect(page.getByLabel('Map legend').getByText('Available victim profiles')).toHaveCount(0)
  await expect(page.locator('.single-city-marker,.case-cluster-marker')).toHaveCount(0)
})

test('county loading errors retry and late responses cannot replace another state', async ({ page }) => {
  let fail=true
  await page.route('**/shr/counties/48.geojson',r=>fail?r.fulfill({status:503}):r.continue())
  await page.goto('/')
  await page.getByLabel('Explore a state').selectOption('48')
  await expect(page.getByRole('alert')).toContainText('503')
  fail=false
  await page.getByRole('button',{name:'Retry counties'}).click()
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await page.getByRole('button',{name:'Reset Map'}).click()
  await page.route('**/shr/counties/06.geojson',async r=>{await new Promise(resolve=>setTimeout(resolve,700));await r.continue().catch(()=>{})})
  await page.getByLabel('Explore a state').selectOption('06')
  await page.getByRole('button',{name:'All States',exact:true}).click()
  await page.getByLabel('Explore a state').selectOption('53')
  await expect(page.locator('#area-title')).toHaveText('Washington')
  await expect(page.locator('path[data-level=county]').first()).toHaveAttribute('data-area-fips',/^53/)
})

test('data loading failures and case retries preserve the journey', async ({ page }) => {
  let fail=true
  await page.route('**/shr/index.json',r=>fail?r.fulfill({status:503}):r.continue())
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Data could not be loaded')
  fail=false
  await page.getByRole('button',{name:'Retry loading'}).click()
  await page.route(`**/cities/${houston.id}.json`,r=>fail?r.continue():r.fulfill({status:503}))
  await chooseCity(page,houston)
  await expect(page.getByRole('alert')).toContainText('503')
  fail=true
  await page.getByRole('button',{name:'Retry cases'}).click()
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
})

test('missing age and year-only dates retain their source meaning', async ({ page }) => {
  await page.goto('/')
  await chooseCity(page,houston)
  const record=houstonCases.find(r=>r.age===null&&r.dateDetail==='YEAR OF DEATH')!
  await page.locator(`[data-case-id="${record.id}"]`).click()
  const profile=page.getByTestId('victim-profile')
  await expect(profile.locator('dt',{hasText:/^Age$/}).locator('..').locator('dd')).toHaveText('Not documented')
  await expect(profile.locator('dt',{hasText:/^year of death$/}).locator('..').locator('dd')).toHaveText(record.date!.slice(0,4))
})

test('Alaska, Hawaii and historical Connecticut geography remain reachable', async ({ page }) => {
  for (const [fips,name] of [['02','Alaska'],['15','Hawaii'],['09','Connecticut']]) {
    await page.goto('/')
    await page.getByLabel('Explore a state').selectOption(fips)
    await expect(page.locator('#area-title')).toHaveText(name)
    await expect(page.locator('path[data-level=county]').first()).toBeVisible()
    if(fips==='09') await expect(page.locator('[data-area-fips="09001"]')).toBeVisible()
  }
})

test('unassigned city profiles remain accessible without an asserted county', async ({ page }) => {
  const city=data.cities.find(c=>!geo.cityCounty[c.id]&&c.caseCount>1)!
  await page.goto('/')
  await page.getByLabel('Find victim profiles by city', { exact: true }).fill(city.label)
  await expect(page.locator('#city-title')).toHaveText(city.label)
  await expect(page.locator('.victim-dot')).toHaveCount(city.caseCount)
  await expect(page.locator('path[data-level=county][data-selected="true"]')).toHaveCount(0)
  await page.locator('.victim-dot').first().click()
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await page.getByRole('button',{name:'Back to city cases'}).click()
  await expect(page.locator('.victim-dot')).toHaveCount(city.caseCount)
})

test('county city clusters sum only available profiles and the layout remains readable', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('path[data-level=state]').first()).toBeVisible()
  await page.screenshot({path:'test-results/shr-national.png'})
  await page.getByLabel('Explore a state').selectOption('48')
  await selectCounty(page, '48201')
  const expected=data.cities.filter(c=>geo.cityCounty[c.id]==='48201')
  await expect(page.locator('.single-city-marker,.case-cluster-marker').first()).toBeVisible()
  const sum=await page.locator('.single-city-marker .marker-count,.case-cluster-marker .marker-count').evaluateAll(nodes=>nodes.reduce((s,n)=>s+Number((n as HTMLElement).dataset.caseCount),0))
  expect(sum).toBe(expected.reduce((s,c)=>s+c.caseCount,0))
  const cluster=page.locator('.case-cluster-marker').first()
  if(await cluster.count()) {
    const key = page.getByLabel('Map legend')
    const symbol = key.locator('.profile-symbol')
    const appearance = (node: Element) => {
      const style = getComputedStyle(node)
      const tip = getComputedStyle(node, '::before')
      return [style.backgroundColor, style.borderColor, style.borderRadius, tip.borderTopColor]
    }
    await expect(key).toHaveText(/FBI reported victims.*Available victim profiles/)
    expect(await cluster.locator('.profile-symbol').evaluate(appearance)).toEqual(await symbol.evaluate(appearance))
    expect(await page.locator('.county-count-marker:not(.missing-symbol)').first().evaluate(appearance))
      .toEqual(await key.locator('.county-symbol:not(.county-symbol--with-profiles, .missing-symbol)').evaluate(appearance))
    const before=await page.locator('.leaflet-tile').first().getAttribute('src')
    await cluster.click()
    await expect.poll(()=>page.locator('.leaflet-tile').first().getAttribute('src')).not.toBe(before)
    await expect(key).toHaveText(/FBI reported victims.*Available victim profiles/)
  }
  await page.screenshot({path:'test-results/shr-county.png'})
  await selectCountyCity(page, houston.id)
  await page.locator('.victim-dot').first().click()
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await page.screenshot({path:'test-results/shr-profile.png'})
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.screenshot({path:'test-results/shr-mobile.png',fullPage:true})
})

test('county statistics and source popovers work with touch on narrow screens', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true })
  try {
    await page.goto('/?state=53')
    await selectCounty(page, '53007')
    const report = page.getByRole('button', { name: 'About reported victims' })
    const profiles = page.getByRole('button', { name: 'About available victim profiles' })
    const popover = page.locator('.area-statistics').getByRole('tooltip')
    const first = (await page.getByTestId('shr-count').boundingBox())!
    const second = (await page.getByTestId('profile-count').boundingBox())!
    expect(first.y).toBe(second.y)
    expect(second.x).toBeGreaterThan(first.x)
    await report.tap()
    await expect(popover).toContainText('FBI Supplementary Homicide Reports (1976–2024)')
    await profiles.tap()
    await expect(popover).toContainText('Women Count USA')
    await profiles.tap()
    await expect(popover).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('combobox', { name: 'Find victim profiles by city' }).fill('Wenatche')
    await page.getByRole('option', { name: 'Wenatchee, WA' }).tap()
    await expect(page.getByTestId('victim-profile')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 665 })
    await profiles.evaluate(button => window.scrollBy(0, button.getBoundingClientRect().bottom - innerHeight + 6))
    await profiles.tap()
    await expect(popover).toHaveAttribute('data-above', 'true')
    await expect(popover).toBeInViewport({ ratio: 0.99 })
  } finally { await page.close() }
})
