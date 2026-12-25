// The /config page fits its window and its heading can be read (issues #491, #492).
// Real Chromium layout: happy-dom does none. CI job: `layout`.
import { test, expect } from '@playwright/test'

for (const width of [1100, 1600]) {
  test(`/config does not scroll sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/config')
    await page.waitForSelector('[data-testid="save-bar"]')
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(over).toBe(0)
    const panel = await page.locator('aside.panel').boundingBox()
    expect(panel.x + panel.width).toBeLessThanOrEqual(width)
    // The preview fits its own column: it does not slide under the panel.
    const stage = await page.locator('[data-testid="preview-stage"]').boundingBox()
    expect(stage.x + stage.width).toBeLessThanOrEqual(panel.x)
  })
}

test('/config heading is light on the dark bar', async ({ page }) => {
  await page.goto('/config')
  const rgb = await page.locator('.config__bar h1').evaluate((el) =>
    getComputedStyle(el).color.match(/\d+/g).slice(0, 3).map(Number),
  )
  const luminance = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
  expect(luminance).toBeGreaterThan(0.6)
})
