// The Schedule slide in a browser with no CSS subgrid (OBS 30 and older, Chromium 103): such a
// browser drops the `subgrid` declaration and keeps the fixed split before it. This test does the
// same to the page's stylesheet (widgets.md rules 145 and 148). CI job: `layout`.
import { test, expect } from '@playwright/test'
import { THEME_PRESETS } from '../src/lib/theme.js'

const FALLBACK = /grid-template-columns:([^;}]+);\s*grid-template-columns:\s*subgrid/g

for (const preset of THEME_PRESETS) {
  test(`/schedule in ${preset} with no subgrid: the numbers stay whole and the tracks in line`, async ({ page }) => {
    let dropped = 0
    await page.route('**/*.css', async (route) => {
      const res = await route.fetch()
      const body = (await res.text()).replace(FALLBACK, (_, columns) => {
        dropped++
        return `grid-template-columns:${columns}`
      })
      await route.fulfill({ response: res, body })
    })
    const dates = ['14–15 Nov', 'TBA', '', '7 Mar']
    const schedule = Array.from({ length: 24 }, (_, i) => ({ date: dates[i % 4], track: `Track number ${i + 1}` }))
    await page.route('**/api/profiles/**', (r) =>
      r.fulfill({ json: { slides: { schedule, scheduleNext: 6 }, theme: { preset } } }),
    )
    await page.goto('/schedule?profile=t')
    await expect(page.locator('[data-testid="schedule-round"]')).toHaveCount(24)
    await page.evaluate(() => document.fonts.ready)
    expect(dropped, 'the stylesheet has the fallback').toBe(1)

    const lines = (testid) =>
      page.locator(`[data-testid="${testid}"]`).evaluateAll((els) =>
        els.map((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
        }),
      )
    expect(await lines('schedule-number'), 'each number is one line').toEqual(schedule.map(() => 1))
    const lefts = await page
      .locator('[data-testid="schedule-track"]')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().x)))
    expect(new Set(lefts.slice(0, 12)).size, 'tracks 1 to 12 share a left edge').toBe(1)
    expect(new Set(lefts.slice(12)).size, 'tracks 13 to 24 share a left edge').toBe(1)
  })
}
