// The Schedule slide has room for 24 rounds on a 1920 x 1080 page (widgets.md rule 146), and the
// Intro slide for 12 people (rule 154).
// Real Chromium layout: happy-dom does none. CI job: `layout`.
import { test, expect } from '@playwright/test'
import { THEME_PRESETS } from '../src/lib/theme.js'

// A logo taller than its limit, so it takes all the room the rule gives it.
const LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="red"/></svg>')}`

for (const preset of THEME_PRESETS) {
  test(`/schedule in ${preset}: 24 rounds fit the page, in two columns of 12`, async ({ page }) => {
    // Dates of different widths, one of them empty, in each column: a grid of its own in each row
    // puts the tracks out of line.
    const dates = ['14–15 Nov', 'TBA', '', '7 Mar']
    const schedule = Array.from({ length: 24 }, (_, i) => ({ date: dates[i % 4], track: `Track number ${i + 1}` }))
    const slides = { series: 'GT World Cup', logo: LOGO, schedule, scheduleNext: 6 }
    await page.route('**/api/profiles/**', (r) => r.fulfill({ json: { slides, theme: { preset } } }))
    await page.goto('/schedule?profile=t')
    const rows = page.locator('[data-testid="schedule-round"]')
    await expect(rows).toHaveCount(24)
    await expect(page.locator('[data-testid="schedule-logo"]')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1080)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1920)
    const boxes = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(new Set(boxes.slice(0, 12).map((b) => b.x)).size, 'rounds 1 to 12 share a column').toBe(1)
    expect(new Set(boxes.slice(12).map((b) => b.x)).size, 'rounds 13 to 24 share a column').toBe(1)
    expect(boxes[12].x).toBeGreaterThanOrEqual(boxes[0].x + boxes[0].width)
    expect(boxes[12].y).toBeCloseTo(boxes[0].y, 0)
    // The cells of each column stay in line.
    const lefts = await page.locator('[data-testid="schedule-track"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x))
    expect(new Set(lefts.slice(0, 12).map(Math.round)).size, 'tracks 1 to 12 share a left edge').toBe(1)
    expect(new Set(lefts.slice(12).map(Math.round)).size, 'tracks 13 to 24 share a left edge').toBe(1)
  })

  test(`/intro in ${preset}: 12 people fit the page, with roles and names in line`, async ({ page }) => {
    const crew = Array.from({ length: 12 }, (_, i) => ({ role: i % 3 ? 'Commentator' : '', name: `Person number ${i + 1}` }))
    await page.route('**/api/profiles/**', (r) =>
      r.fulfill({ json: { slides: { series: 'GT World Cup', logo: LOGO, crew }, theme: { preset } } }),
    )
    await page.goto('/intro?profile=t')
    await expect(page.locator('[data-testid="intro-person"]')).toHaveCount(12)
    await expect(page.locator('[data-testid="intro-logo"]')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1080)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1920)
    const lefts = await page.locator('[data-testid="intro-name"]').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().x)))
    expect(new Set(lefts).size, 'the names share a left edge').toBe(1)
  })
}
