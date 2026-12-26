// The /config page fits its window and its heading can be read (issues #491, #492).
// Real Chromium layout: happy-dom does none. CI job: `layout`.
import { test, expect } from '@playwright/test'

// The template's global styles in app.css follow the OS theme. Its light colours are the ones that
// cannot be read on the editor's dark page, so a dark scheme would let these tests pass on a leak.
test.use({ colorScheme: 'light' })

/** The page does not scroll sideways, the panel is in the window and the preview is beside it. */
async function expectFits(page, width) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBe(0)
  const panel = await page.locator('aside.panel').boundingBox()
  expect(panel.x + panel.width).toBeLessThanOrEqual(width)
  // The preview fits its own column: it does not slide under the panel.
  const stage = await page.locator('[data-testid="preview-stage"]').boundingBox()
  expect(stage.x + stage.width).toBeLessThanOrEqual(panel.x)
}

for (const width of [1100, 1600]) {
  test(`/config does not scroll sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/config')
    await page.waitForSelector('[data-testid="save-bar"]')
    await expectFits(page, width)
  })
}

test('/config fits again after the window narrows from 1600px to 1100px', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/config')
  await page.waitForSelector('[data-testid="save-bar"]')
  const stage = page.locator('[data-testid="preview-stage"]')
  const wide = (await stage.boundingBox()).width
  await page.setViewportSize({ width: 1100, height: 900 })
  await expect.poll(async () => (await stage.boundingBox()).width).toBeLessThan(wide)
  await expectFits(page, 1100)
})

/** The luminance (0 to 1) of an element's `prop` colour; the colour must be opaque. */
const luminance = (locator, prop) =>
  locator.evaluate((el, p) => {
    const [r, g, b, a = 1] = getComputedStyle(el)[p].match(/[\d.]+/g).map(Number)
    if (a !== 1) throw new Error(`${p} is not opaque`)
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  }, prop)
const fontOf = (locator) => locator.evaluate((el) => getComputedStyle(el).fontFamily)

test('/config heading is light on the dark bar', async ({ page }) => {
  await page.goto('/config')
  expect(await luminance(page.locator('.config__bar h1'), 'color')).toBeGreaterThan(0.6)
})

test('/config code chip is light text on a dark chip', async ({ page }) => {
  await page.goto('/config')
  const chip = page.locator('.section-note code').first()
  expect(await luminance(chip, 'color')).toBeGreaterThan(0.6)
  expect(await luminance(chip, 'backgroundColor')).toBeLessThan(0.25)
})

test('/config headings use the page font', async ({ page }) => {
  await page.goto('/config')
  const font = await fontOf(page.locator('.config'))
  expect(font).toContain('Saira')
  expect(await fontOf(page.locator('.config__bar h1'))).toBe(font)
  for (const h2 of await page.locator('.panel__group h2').all()) expect(await fontOf(h2)).toBe(font)
})
