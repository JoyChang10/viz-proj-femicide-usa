import { expect, test } from '@playwright/test'

test('theme changes reach map, UI, trends and demographics while preserving chart contrast', async ({ page }) => {
  await page.goto('/')
  const state = page.locator('.national-overview [data-area-fips="48"]')
  const legend = page.locator('.color-ramp')
  const heatmap = page.locator('.dc-heatmap-panel td')
  await expect(state).toHaveAttribute('data-rate', '2.56')
  await expect(heatmap.first()).toBeAttached()

  const sample = async (selector: string, property: string) =>
    page.locator(selector).first().evaluate((element, key) => getComputedStyle(element).getPropertyValue(key), property)
  const nationalPaint = () => Promise.all([
    sample('.national-overview [data-area-fips="48"]', 'fill'),
    sample('.color-ramp', 'background-image'),
    sample('.site-header', 'border-top-color'),
    sample('html', 'background-color'),
    sample('h1', 'color'),
    sample('.dc-heatmap-panel td', 'background-color'),
    sample('.dc-coverage-segment.dc-coverage-male', 'background-color'),
    sample('.dc-coverage-segment.dc-coverage-female', 'background-color'),
    sample('.dc-coverage-segment.dc-coverage-unknown', 'background-color'),
  ])
  const original = await nationalPaint()
  const contrast = await heatmap.evaluateAll(cells => {
    const ctx = document.createElement('canvas').getContext('2d')!
    const luminance = (color: string) => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map(value => {
        const channel = value / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      })
      return r * 0.2126 + g * 0.7152 + b * 0.0722
    }
    return Math.min(...cells.map(cell => {
      const style = getComputedStyle(cell)
      const foreground = luminance(style.color)
      const background = luminance(style.backgroundColor)
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
    }))
  })
  expect(contrast).toBeGreaterThanOrEqual(4.5)
  expect(new Set(original.slice(-3)).size).toBe(3)

  const alternate = await page.addStyleTag({ content: ':root { --teal: #3284a1; --gold: #dd9b34; --near-black: #252330; --white: #f6f5ff; }' })
  const recolored = await nationalPaint()
  expect(recolored.every((color, index) => color !== original[index])).toBe(true)
  await expect(legend).toBeVisible()
  await alternate.evaluate(style => { style.parentNode?.removeChild(style) })
  expect(await nationalPaint()).toEqual(original)

  await page.getByLabel('Explore a state or territory').selectOption('48')
  await expect(page.locator('.trend-state-line').first()).toBeVisible()
  await expect(page.locator('.county-count-marker[data-county-fips="48201"]')).toBeVisible()
  const chartPaint = () => Promise.all([
    sample('.trend-state-line', 'stroke'),
    sample('.trend-us-line', 'stroke'),
    sample('.trend-worse-area', 'background-color'),
    sample('.trend-better-area', 'background-color'),
    sample('.county-count-marker[data-county-fips="48201"] .county-half--reported', 'background-color'),
  ])
  const trendColors = await chartPaint()
  expect(new Set(trendColors.slice(0, 4)).size).toBe(4)
  expect(trendColors[0]).toBe(await sample('.trend-state-swatch', 'border-top-color'))
  expect(await sample('.pdc-bar-weapon', 'background-color')).toBe(original[7])
  const teal = await page.addStyleTag({ content: ':root { --teal: #3284a1; }' })
  const alternativeTrendColors = await chartPaint()
  expect(alternativeTrendColors.slice(0, 4)).toEqual(trendColors.slice(0, 4))
  expect(alternativeTrendColors[4]).not.toBe(trendColors[4])
  await teal.evaluate(style => { style.parentNode?.removeChild(style) })
  const gold = await page.addStyleTag({ content: ':root { --gold: #dd9b34; }' })
  expect((await chartPaint())[0]).not.toBe(trendColors[0])
  expect(await sample('.pdc-bar-weapon', 'background-color')).not.toBe(original[7])
  await gold.evaluate(style => { style.parentNode?.removeChild(style) })
  expect(await chartPaint()).toEqual(trendColors)
})
