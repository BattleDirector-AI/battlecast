// Text stays in its widget at every text size (overlay-config rule 39b, issue #485).
// Real Chromium layout. The check asks one question of each box that clips: does the box remove
// ink of its own text? To answer it:
// - Only text is painted, in black on white. So a clipped glow, plate or badge is not a cut.
// - The page clock is stopped once the page has settled. So no dwell, tower page or animation
//   changes the picture, and two pictures of the same state are always equal.
// - Boxes are tested one at a time, from the outside in. The boxes around the tested box do not
//   clip, so a cut that two nested boxes share is found. The boxes in it still clip.
// Text that is cut at 100 is the rule's exception, so it never fails at another size.
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_CONFIG } from '../src/lib/overlayConfig.js'
import { THEME_PRESETS } from '../src/lib/theme.js'
import { setWidgetTextScale } from '../src/lib/configEditor.js'

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../spec/v1/fixtures')
const KEYS = ['tower', 'battle', 'driver', 'qualifying', 'racecontrol', 'onboard', 'updates', 'info', 'weather', 'replay']
const SIZES = [100, 115, 130, 150, 200]
const FIXTURE_NAMES = ['race-close-battle', 'qualifying-target', 'qualifying-sector-a', 'race-weather', 'race-events', 'race-finish', 'race-tower-metrics', 'race-onboard-telemetry', 'replay']
const BADGES = '.row__finish--dnf, .row__finish--dq'

// Cuts that are known and tracked, as `cut -> the smallest textScale where it is cut`. Remove an
// entry when its issue closes.
const KNOWN_CUTS = new Map()
const isKnown = (cut, size) => size >= (KNOWN_CUTS.get(cut) ?? Infinity)

/** A `spec/v1` fixture. No fixture is a replay, so `replay` is a race fixture with that mode. */
function loadState(name) {
  if (name === 'replay') return { ...loadState('race-close-battle'), mode: 'replay' }
  const state = JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'))
  // The first event is the card that shows: the penalty has every part, the detail line included.
  if (state.race_events) state.race_events.sort((a, b) => (b.type === 'penalty') - (a.type === 'penalty'))
  return state
}

/** The profile at `size`: each widget's slot grows with its text, as the editor sets it (rule 41).
 *  The lower thirds stay up and the on-board HUD does not wait for them, so all are measured. The
 *  HUD shows every identity field, and the tower its metric cells when a car has them. */
function profileAt(state, theme, size) {
  let config = DEFAULT_CONFIG
  for (const k of KEYS) config = setWidgetTextScale(config, k, size)
  const widgets = structuredClone(Object.fromEntries(KEYS.map((k) => [k, config.widgets[k]])))
  widgets.driver.trigger = widgets.qualifying.trigger = 'persistent'
  widgets.onboard.waitForLowerThird = false
  for (const field of Object.keys(widgets.onboard.driverInfo)) widgets.onboard.driverInfo[field] = true
  if (state.vehicles.some((v) => v.tire_compound)) {
    for (const field of Object.keys(widgets.tower.towerMetrics)) widgets.tower.towerMetrics[field] = true
  }
  return { widgets, theme: { preset: theme } }
}

/** Opens `/all` at `size`, waits until the fixture is drawn in its fonts, and stops the clock. */
async function openAll(page, state, theme, size) {
  await page.unrouteAll()
  await page.route('**/api/profiles/**', (r) => r.fulfill({ json: profileAt(state, theme, size) }))
  // The first snapshot is the race update box's baseline, so an event shows only from the second.
  const body = [{ ...state, race_events: [] }, state].map((s) => `event: state\ndata: ${JSON.stringify(s)}\n\n`).join('')
  await page.route('**/feed/events', (r) =>
    r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body }),
  )
  await page.goto(`/all?profile=t&motion=reduced&src=${encodeURIComponent('/feed/events')}`)
  await expect(page.locator('[data-widget="tower"] .row__name').first()).toBeVisible()
  if (state.race_events?.length) await expect(page.locator('[data-testid="race-update"]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // One second lets every measure-and-place step finish; the shortest dwell is six.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
}

const TEXT_ONLY = `
  *, *::before, *::after {
    color: #000 !important; -webkit-text-fill-color: #000 !important; -webkit-text-stroke: 0 !important;
    text-shadow: none !important; background: none !important; box-shadow: none !important;
    border-color: transparent !important; outline: none !important; filter: none !important;
    backdrop-filter: none !important; animation: none !important; transition: none !important;
  }
  html { background: #fff !important; }
  img, svg { visibility: hidden !important; }
  [data-badge] { overflow: clip !important; }
  [data-uncut] { overflow: visible !important; text-overflow: clip !important; }
`

/** Marks each box that clips its own text or a child's, outermost first. A finish badge does not
 *  clip, but its text must stay inside its border, so it is made to clip there. */
async function markBoxes(page) {
  await page.addStyleTag({ content: TEXT_ONLY })
  return page.evaluate((badges) => {
    const out = []
    for (const el of document.querySelectorAll(badges)) el.setAttribute('data-badge', '')
    for (const el of document.querySelectorAll('[data-widget] *')) {
      const cs = getComputedStyle(el)
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
      const r = el.getBoundingClientRect()
      if (!el.textContent.trim() || !r.width || !r.height) continue
      let depth = 0
      for (let p = el.parentElement.closest('[data-box]'); p; p = p.parentElement.closest('[data-box]')) depth++
      // A box that stops clipping loses its zero minimum size; keep it, so nothing moves.
      if (cs.minWidth === 'auto') el.style.minWidth = '0'
      if (cs.minHeight === 'auto') el.style.minHeight = '0'
      el.setAttribute('data-box', out.length)
      out.push({
        id: out.length,
        depth,
        slot: el.closest('[data-widget]').getAttribute('data-widget'),
        name: el.className.toString().split(' ')[0] || el.tagName,
      })
    }
    return out
  }, BADGES)
}

/** Uncuts exactly the boxes `ids`, and paints only the widget `slot`: a neighbour's text drawn over
 *  a cut would hide it. */
const paint = (page, slot, ids) =>
  page.evaluate(
    ([s, list]) => {
      for (const el of document.querySelectorAll('[data-widget]')) {
        el.style.visibility = el.getAttribute('data-widget') === s ? '' : 'hidden'
      }
      for (const el of document.querySelectorAll('[data-box]')) {
        el.toggleAttribute('data-uncut', list.includes(Number(el.getAttribute('data-box'))))
      }
    },
    [slot, ids],
  )

const rects = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-widget] *')].map((el) => {
      const r = el.getBoundingClientRect()
      return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(' ')
    }),
  )

/** The page area that holds widget `slot`, with room for the text that comes out of an uncut box. */
const around = (page, slot) =>
  page.evaluate((s) => {
    const room = 200
    const all = [...document.querySelectorAll(`[data-widget="${s}"], [data-widget="${s}"] *`)].map((el) => el.getBoundingClientRect())
    const x = Math.max(0, Math.min(...all.map((r) => r.left)) - room)
    const y = Math.max(0, Math.min(...all.map((r) => r.top)) - room)
    return {
      x,
      y,
      width: Math.min(window.innerWidth, Math.max(...all.map((r) => r.right)) + room) - x,
      height: Math.min(window.innerHeight, Math.max(...all.map((r) => r.bottom)) + room) - y,
    }
  }, slot)

/** The text each clipping box cuts, as `slot box: text`. `css` breaks the page on purpose. */
async function cutText(page, state, theme, size, css = '') {
  await openAll(page, state, theme, size)
  if (css) await page.addStyleTag({ content: css })
  const boxes = await markBoxes(page)
  expect(boxes.length, 'clipping boxes found').toBeGreaterThan(0)
  const settled = await rects(page)
  const cuts = []
  for (const slot of new Set(boxes.map((b) => b.slot))) {
    const mine = boxes.filter((b) => b.slot === slot)
    const clip = await around(page, slot)
    const shoot = () => page.screenshot({ animations: 'disabled', clip })
    for (let depth = 0; mine.some((b) => b.depth === depth); depth++) {
      const outer = mine.filter((b) => b.depth < depth).map((b) => b.id)
      const level = mine.filter((b) => b.depth === depth)
      await paint(page, slot, outer)
      const before = await shoot()
      // Boxes of one depth never hold each other, so one picture clears them all. Only when that
      // picture differs is each box tried alone.
      await paint(page, slot, [...outer, ...level.map((b) => b.id)])
      expect(await rects(page), `${slot} at ${size}: uncutting a box moved the layout`).toEqual(settled)
      if (!(await cutPixels(page, clip, size, before, await shoot())).count) continue
      for (const b of level) {
        await paint(page, slot, [...outer, b.id])
        const { count, area } = await cutPixels(page, clip, size, before, await shoot())
        if (count) cuts.push(`${slot} ${b.name}: ${await textIn(page, b.id, area)}`)
      }
    }
  }
  return cuts
}

/** The text of box `id` that is drawn in `area`. */
const textIn = (page, id, area) =>
  page.evaluate(
    ([i, a]) => {
      const walk = document.createTreeWalker(document.querySelector(`[data-box="${i}"]`), NodeFilter.SHOW_TEXT)
      const out = []
      while (walk.nextNode()) {
        if (!walk.currentNode.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(walk.currentNode)
        const r = range.getBoundingClientRect()
        if (r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top) {
          out.push(walk.currentNode.textContent.trim())
        }
      }
      // Ink can lie outside its text's own rectangle (a descender): name the whole box then.
      return out.join(' ') || document.querySelector(`[data-box="${i}"]`).textContent.trim()
    },
    [id, area],
  )

// Anti-aliasing at a box edge moves one pixel by a few levels. Cut text moves many pixels a lot. A
// strip one device pixel thick (half a CSS pixel) at 100 is the rounding of a box edge, not a cut.
// The ink grows with the text, so above 100 the same strip is up to two device pixels thick.
const MIN_LEVEL = 48
const MIN_PIXELS = 3

/** How many pixels differ by `MIN_LEVEL` or more, and the CSS-pixel area that holds them. The count
 *  is 0 when it is under `MIN_PIXELS` or the area is a rounding strip. */
async function cutPixels(page, clip, size, a, b) {
  if (a.equals(b)) return { count: 0 }
  return page.evaluate(
    async ([x, y, level, min, origin, rounding]) => {
      const data = async (s) => {
        const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
        const i = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const c = new OffscreenCanvas(i.width, i.height).getContext('2d')
        c.drawImage(i, 0, 0)
        return c.getImageData(0, 0, i.width, i.height)
      }
      const [p, q] = await Promise.all([data(x), data(y)])
      const area = { left: Infinity, top: Infinity, right: 0, bottom: 0 }
      let count = 0
      for (let k = 0; k < p.data.length; k += 4) {
        // Black text on white: one channel tells it all.
        if (Math.abs(p.data[k] - q.data[k]) < level) continue
        count++
        const px = (k / 4) % p.width
        const py = Math.floor(k / 4 / p.width)
        area.left = Math.min(area.left, px)
        area.right = Math.max(area.right, px + 1)
        area.top = Math.min(area.top, py)
        area.bottom = Math.max(area.bottom, py + 1)
      }
      const thin = area.right - area.left <= rounding || area.bottom - area.top <= rounding
      for (const side of Object.keys(area)) {
        area[side] = area[side] / window.devicePixelRatio + (side === 'left' || side === 'right' ? origin.x : origin.y)
      }
      return { count: count < min || thin ? 0 : count, area }
    },
    [a.toString('base64'), b.toString('base64'), MIN_LEVEL, MIN_PIXELS, clip, Math.ceil(size / 100)],
  )
}

/** The fixtures retire a car as DNF only. When `state` holds one, another car becomes DQ, so both
 *  badges are measured. Returns whether it did. */
function markDisqualified(state) {
  const dnf = state.vehicles.find((v) => v.finish_status === 2)
  if (!dnf) return false
  const dq = state.vehicles.find((v) => v !== dnf && v.finish_status !== 1) ?? state.vehicles.find((v) => v !== dnf)
  dq.finish_status = 3
  return true
}

const nameSize = (page) =>
  page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.row__name')).fontSize))

test.beforeEach(({ page }) => page.clock.install())

// A check that finds nothing can also be a check that sees nothing. Each case cuts one text on
// purpose, in one kind of box, and the check must name it.
const FAULTS = [
  ['a cell that clips its own text', '.row__name { flex: 0 0 1em !important; width: 1em !important; min-width: 0 !important; }', /^tower row__name: /],
  ['a widget frame that clips a child', '.bc-battle { height: 60px !important; }', /^battle bc-battle: /],
  ['a finish badge', '.row__finish--dnf { width: 1em !important; min-width: 0 !important; padding: 0 !important; }', /^tower row__finish: DNF$/],
]
for (const [what, css, expected] of FAULTS) {
  test(`the check finds text cut by ${what}`, async ({ page }) => {
    const cuts = await cutText(page, loadState('race-events'), 'modern', 100, css)
    expect(cuts.filter((c) => expected.test(c)), `the cuts found: ${cuts.join(' | ')}`).not.toEqual([])
  })
}

// The boxes the check must reach. A box that a fixture or the mocked profile stops drawing would
// leave the check with no message.
const EXPECTED_BOXES = [
  'bc-battle',
  'bc-class-chip__label',
  'bc-info__line',
  'bc-onboard__car',
  'bc-onboard__car-text',
  'bc-racecontrol',
  'bc-ru__detail',
  'bc-ru__detail-text',
  'bc-weather',
  'bc-weather__conditions',
  'lt3',
  'row__finish',
  'row__name',
  'row__tire-compound',
  'tower',
]

test('the fixtures draw every widget and every clipping box', async ({ page }) => {
  const seen = new Set()
  const names = new Set()
  for (const name of FIXTURE_NAMES) {
    await openAll(page, loadState(name), 'modern', 100)
    for (const key of KEYS) if ((await page.locator(`[data-widget="${key}"]`).innerText()).trim()) seen.add(key)
    for (const box of await markBoxes(page)) names.add(box.name)
  }
  expect([...seen].sort()).toEqual([...KEYS].sort())
  expect([...names].sort()).toEqual(EXPECTED_BOXES)
})

for (const theme of THEME_PRESETS) {
  for (const name of FIXTURE_NAMES) {
    test(`${name} in ${theme}: no text is cut at a size above 100`, async ({ page }) => {
      const state = loadState(name)
      const badges = markDisqualified(state)
      const cut = {}
      let baseline
      let baseSize
      for (const size of SIZES) {
        const at = await cutText(page, state, theme, size)
        const fontSize = await nameSize(page)
        if (size === 100) {
          baseline = new Set(at)
          baseSize = fontSize
        }
        expect(fontSize, `the text size took effect at ${size}`).toBeCloseTo(baseSize * (size / 100), 1)
        const shown = (await page.locator(BADGES).allTextContents()).map((t) => t.trim())
        if (badges) expect(shown, `a DNF badge at ${size}`).toContain('DNF')
        if (badges) expect(shown, `a DQ badge at ${size}`).toContain('DQ')
        // A badge is never allowed to lose its text, at 100 included.
        cut[size] = at.filter((c) => c.startsWith('tower row__finish') || (!baseline.has(c) && !isKnown(c, size)))
      }
      expect(cut, 'the text cut at each textScale').toEqual({ 100: [], 115: [], 130: [], 150: [], 200: [] })
    })
  }
}
