// Text stays in its widget at every text size (overlay-config rule 39b, issue #485).
// Real Chromium layout. For each box that clips and holds text, a screenshot of the box is
// compared with a screenshot after `overflow` is switched off. A box whose pixels change has
// cut text. A box cut at 100 is the rule's exception, so it never fails at another size.
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_CONFIG } from '../src/lib/overlayConfig.js'
import { setWidgetTextScale } from '../src/lib/configEditor.js'

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../spec/v1/fixtures')
const KEYS = ['tower', 'battle', 'driver', 'qualifying', 'racecontrol', 'onboard', 'updates', 'info', 'weather', 'replay']
const SIZES = [100, 115, 130, 150, 200]
const FIXTURE_NAMES = ['race-close-battle', 'qualifying-target', 'qualifying-sector-a', 'race-weather', 'race-events', 'race-finish']
const THEMES = ['modern', 'vintage80']

// Cuts that are known and tracked, as `key -> the smallest textScale where it is cut`. Remove an
// entry when its issue closes.
const KNOWN_CUTS = new Map()
const isKnown = (key, size) => size >= (KNOWN_CUTS.get(key) ?? Infinity)

const loadState = (name) =>
  JSON.stringify(JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8')))

/** Opens `/all` with the widgets sized as rule 41 sets them at `size`, and waits for the page to settle. */
async function openAll(page, state, theme, size) {
  // The geometry rule 41 makes: each widget's slot grows with its text, as the editor sets it.
  let config = DEFAULT_CONFIG
  for (const k of KEYS) config = setWidgetTextScale(config, k, size)
  const widgets = Object.fromEntries(KEYS.map((k) => [k, config.widgets[k]]))
  await page.route('**/api/profiles/**', (r) => r.fulfill({ json: { widgets, theme: { preset: theme } } }))
  await page.route('**/feed/events', (r) =>
    r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: `event: state\ndata: ${state}\n\n` }),
  )
  await page.goto(`/all?profile=t&motion=reduced&src=${encodeURIComponent('/feed/events')}`)
  await page.waitForSelector('[data-testid]', { timeout: 15_000 })
  await page.waitForTimeout(2500)
  await page.evaluate(() => document.fonts.ready)
}

/** The clipping boxes that hold their own text, as `key -> clip rectangle`, after the page settles. */
async function cutBoxes(page, state, theme, size) {
  await openAll(page, state, theme, size)
  const boxes = await page.evaluate(() => {
    const out = []
    let i = 0
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el)
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const pad = parseFloat(cs.fontSize) || 16
      el.setAttribute('data-clipcheck', String(i))
      out.push({
        i: i++,
        slot: el.closest('[data-widget]')?.getAttribute('data-widget') ?? '',
        key: `${el.className.toString().split(' ')[0] || el.tagName}|${el.textContent.trim().slice(0, 24)}`,
        clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + 2 * pad, height: r.height + 2 * pad },
      })
    }
    return out
  })
  // Rule 41 makes the slots overlap, and a plate drawn over a cut would hide it. So each box is
  // shot with every other widget hidden.
  const shots = async () => {
    const out = []
    for (const slot of new Set(boxes.map((b) => b.slot))) {
      await page.evaluate((s) => {
        let st = document.getElementById('clipcheck-solo')
        if (!st) document.head.append((st = Object.assign(document.createElement('style'), { id: 'clipcheck-solo' })))
        st.textContent = `[data-widget]:not([data-widget="${s}"]) { visibility: hidden !important; }`
      }, slot)
      for (const b of boxes) if (b.slot === slot) out[b.i] = await page.screenshot({ clip: b.clip, animations: 'disabled' })
    }
    return out
  }
  const fontSize = await page.evaluate(() => { const e = document.querySelector('.row__name'); return e ? parseFloat(getComputedStyle(e).fontSize) : null })
  expect(boxes.length, 'clipping boxes found').toBeGreaterThan(0)
  const before = await shots()
  const again = await shots()
  await page.addStyleTag({ content: '[data-clipcheck] { overflow: visible !important; text-overflow: clip !important; }' })
  const after = await shots()
  const still = boxes.filter((b, k) => before[k].equals(again[k]) && !before[k].equals(after[k]))
  const out = []
  for (const b of still) {
    const k = boxes.indexOf(b)
    if ((await strongPixels(page, before[k], after[k])) >= MIN_PIXELS) out.push(b.key)
  }
  return { cut: out, fontSize }
}

// Anti-aliasing at a box edge moves one pixel by a few levels. Cut text moves many pixels a lot.
const MIN_LEVEL = 48
const MIN_PIXELS = 3

/** How many pixels differ by `MIN_LEVEL` or more in one colour channel. */
function strongPixels(page, a, b) {
  return page.evaluate(
    async ([x, y, level]) => {
      const load = (s) =>
        new Promise((res) => {
          const i = new Image()
          i.onload = () => res(i)
          i.src = `data:image/png;base64,${s}`
        })
      const data = async (s) => {
        const i = await load(s)
        const cv = document.createElement('canvas')
        cv.width = i.width
        cv.height = i.height
        const c = cv.getContext('2d')
        c.drawImage(i, 0, 0)
        return c.getImageData(0, 0, i.width, i.height).data
      }
      const [da, db] = await Promise.all([data(x), data(y)])
      let n = 0
      for (let k = 0; k < da.length; k += 4) {
        if (Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2])) >= level) n++
      }
      return n
    },
    [a.toString('base64'), b.toString('base64'), MIN_LEVEL],
  )
}

for (const theme of THEMES) {
  for (const name of FIXTURE_NAMES) {
    test(`${name} in ${theme}: no text is cut at a size above 100`, async ({ page }) => {
      const state = loadState(name)
      const base = await cutBoxes(page, state, theme, 100)
      const baseline = new Set(base.cut)
      const cut = {}
      for (const size of SIZES.filter((s) => s !== 100)) {
        await page.unrouteAll()
        const at = await cutBoxes(page, state, theme, size)
        if (base.fontSize) expect(at.fontSize, `the text size took effect at ${size}`).toBeGreaterThan(base.fontSize * (size / 100) * 0.95)
        cut[size] = at.cut.filter((k) => !baseline.has(k) && !isKnown(k, size))
      }
      expect(cut, 'the text cut at each textScale').toEqual({ 115: [], 130: [], 150: [], 200: [] })
    })
  }
}

// A finish badge (DNF, DQ) draws a border around its text but does not clip it, so the check above
// cannot see text that spills out of it. This one compares the text's rectangle with the badge's.
for (const theme of THEMES) {
  for (const name of ['race-finish', 'race-events']) {
    test(`${name} in ${theme}: DNF and DQ text stays inside its badge at every size`, async ({ page }) => {
      // One retired car is marked disqualified, so both badges are measured.
      const parsed = JSON.parse(loadState(name))
      const dnf = parsed.vehicles.find((v) => v.finish_status === 2)
      expect(dnf, 'the fixture holds a DNF').toBeTruthy()
      const dq = parsed.vehicles.find((v) => v !== dnf && v.finish_status !== 1) ?? parsed.vehicles.find((v) => v !== dnf)
      dq.finish_status = 3
      const state = JSON.stringify(parsed)
      const spill = {}
      for (const size of SIZES) {
        await page.unrouteAll()
        await openAll(page, state, theme, size)
        const badges = await page.evaluate(() =>
          [...document.querySelectorAll('.row__finish--dnf, .row__finish--dq')].map((el) => {
            const box = el.getBoundingClientRect()
            const range = document.createRange()
            range.selectNodeContents(el)
            const t = range.getBoundingClientRect()
            return { text: el.textContent.trim(), over: Math.max(box.left - t.left, t.right - box.right, box.top - t.top, t.bottom - box.bottom) }
          }),
        )
        expect(badges.map((b) => b.text).sort(), `a DNF and a DQ badge at ${size}`).toContain('DQ')
        expect(badges.map((b) => b.text), `a DNF and a DQ badge at ${size}`).toContain('DNF')
        spill[size] = badges.filter((b) => b.over > 0.5).map((b) => `${b.text} by ${b.over.toFixed(1)}px`)
      }
      expect(spill, 'badge text outside its badge at each textScale').toEqual({ 100: [], 115: [], 130: [], 150: [], 200: [] })
    })
  }
}
