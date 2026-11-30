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
  await expect(sidebar.getByText('1976–2024')).toBeVisible()
  await expect(sidebar.getByText(/Select a state or zoom in over it/)).toBeVisible()
  expect((await map.boundingBox())!.width / (await sidebar.boundingBox())!.width).toBeCloseTo(58 / 42, 1)
  await expect(trends).toHaveCount(0)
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
  await expect(page.locator('.marker-key')).toContainText('FBI reported victims')
  await expect(page.locator('.choropleth-legend')).toHaveCount(0)
  const marker = page.locator('.county-count-marker[data-county-fips="48201"]')
  await expect(marker).toHaveText(harris.properties.count!.toLocaleString('en-US'))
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
  await expect(page.locator(`#county-select option[value="${hidden.properties.fips}"]`)).toContainText(hidden.properties.name)
  await marker.focus()
  await expect(page.locator('.leaflet-tooltip')).toContainText('reported victims (FBI SHR)')
  await page.keyboard.press('Enter')
  await expect(profiles).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('shr-count')).toHaveText(harris.properties.count!.toLocaleString('en-US'))
  const linked = data.cities.filter(c=>geo.cityCounty[c.id]==='48201')
  await expect(page.getByTestId('profile-count')).toContainText(linked.reduce((s,c)=>s+c.caseCount,0).toLocaleString('en-US'))
  await expect(sidebar.getByRole('heading', { name: 'Individual Victim Profiles' })).toBeVisible()
  await expect(page.locator('.county-profiles')).toContainText('These documented cases come from a separate collection.')
  await expect(page.locator('[data-area-fips="48201"]')).toHaveAttribute('fill', 'var(--map-land)')
  await expect(page.locator('[data-area-fips="48201"]')).toHaveAttribute('stroke', 'var(--gold)')
  await expect(page.locator('.county-count-marker,.choropleth-legend')).toHaveCount(0)
  await expect(page.locator('.marker-key')).toContainText('Women Count USA documented profiles')
  await selectCountyCity(page, houston.id)
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
  await page.getByRole('button',{name:'Close city cases'}).click()
  await page.locator(`.single-city-marker:has([data-city-id="${houston.id}"])`).click()
  await expect(page.locator('.victim-dot')).toHaveCount(houston.caseCount)
  await page.getByRole('button',{name:'Texas Counties',exact:true}).click()
  await expect(sidebar.getByRole('heading', { name: 'Texas', exact: true })).toBeVisible()
  await expect(trends).toBeVisible()
  await expect(page.locator('.single-city-marker,.case-cluster-marker')).toHaveCount(0)
  await page.getByRole('button',{name:'All States',exact:true}).click()
  await expect(page.getByLabel('State rate legend')).toContainText('2024')
  await expect(trends).toHaveCount(0)
  await expect(page.locator('path[data-level=state]')).toHaveCount(geo.states.features.filter(f => Number(f.properties.fips) <= 56).length)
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
    await page.getByLabel('Choose a state or territory').selectOption(area.state)
    await selectCounty(page, area.fips)
    const boundary = page.locator(`[data-area-fips="${area.fips}"]`)
    await expect(boundary).toHaveAttribute('fill','var(--map-land)')
    await expect(boundary).toHaveAttribute('data-count',count)
    await expect(page.getByTestId('shr-count')).toHaveText(label)
  }
})

test('county loading errors retry and late responses cannot replace another state', async ({ page }) => {
  let fail=true
  await page.route('**/shr/counties/48.geojson',r=>fail?r.fulfill({status:503}):r.continue())
  await page.goto('/')
  await page.getByLabel('Choose a state or territory').selectOption('48')
  await expect(page.getByRole('alert')).toContainText('503')
  fail=false
  await page.getByRole('button',{name:'Retry counties'}).click()
  await expect(page.locator('path[data-level=county]').first()).toBeVisible()
  await page.getByRole('button',{name:'Reset Map'}).click()
  await page.route('**/shr/counties/06.geojson',async r=>{await new Promise(resolve=>setTimeout(resolve,700));await r.continue().catch(()=>{})})
  await page.getByLabel('Choose a state or territory').selectOption('06')
  await page.getByRole('button',{name:'All States',exact:true}).click()
  await page.getByLabel('Choose a state or territory').selectOption('53')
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

test('Alaska, Hawaii, historical Connecticut and Guam geography remain reachable', async ({ page }) => {
  for (const [fips,name] of [['02','Alaska'],['15','Hawaii'],['09','Connecticut'],['66','Guam']]) {
    await page.goto('/')
    await page.getByLabel('Choose a state or territory').selectOption(fips)
    await expect(page.locator('#area-title')).toHaveText(name)
    await expect(page.locator('path[data-level=county]').first()).toBeVisible()
    if(fips==='09') await expect(page.locator('[data-area-fips="09001"]')).toBeVisible()
  }
})

test('unassigned city profiles remain accessible without an asserted county', async ({ page }) => {
  const city=data.cities.find(c=>!geo.cityCounty[c.id]&&c.caseCount>1)!
  await page.goto('/')
  await page.getByLabel('Find individual profiles by city', { exact: true }).fill(city.label)
  await expect(page.locator('#city-title')).toHaveText(city.label)
  await expect(page.locator('.victim-dot')).toHaveCount(city.caseCount)
  await expect(page.locator('path[data-level=county][stroke="var(--gold)"]')).toHaveCount(0)
  await page.locator('.victim-dot').first().click()
  await expect(page.getByTestId('victim-profile')).toBeVisible()
  await page.getByRole('button',{name:'Back to city cases'}).click()
  await expect(page.locator('.victim-dot')).toHaveCount(city.caseCount)
})

test('county city clusters sum only available profiles and the layout remains readable', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('path[data-level=state]').first()).toBeVisible()
  await page.screenshot({path:'test-results/shr-national.png'})
  await page.getByLabel('Choose a state or territory').selectOption('48')
  await selectCounty(page, '48201')
  const expected=data.cities.filter(c=>geo.cityCounty[c.id]==='48201')
  await expect(page.locator('.single-city-marker,.case-cluster-marker').first()).toBeVisible()
  const sum=await page.locator('.single-city-marker .marker-count,.case-cluster-marker .marker-count').evaluateAll(nodes=>nodes.reduce((s,n)=>s+Number((n as HTMLElement).dataset.caseCount),0))
  expect(sum).toBe(expected.reduce((s,c)=>s+c.caseCount,0))
  const cluster=page.locator('.case-cluster-marker').first()
  if(await cluster.count()) {
    const before=await page.locator('.leaflet-tile').first().getAttribute('src')
    await cluster.click()
    await expect.poll(()=>page.locator('.leaflet-tile').first().getAttribute('src')).not.toBe(before)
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
