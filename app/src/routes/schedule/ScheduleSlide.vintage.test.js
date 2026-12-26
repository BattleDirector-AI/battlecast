/* The Schedule slide's look per preset and its lack of an entrance — widgets.md rules 147–150,
 * ADR 0044, how/renderer.md "Schedule slide". The rules are read from the component source, as
 * EventSlide.vintage.test.js does: happy-dom applies no stylesheet. The last block renders
 * `/schedule` and checks that every styled selector names an element the slide draws. */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { tick, flushSync } from 'svelte'
import App from '../../App.svelte'

const sources = import.meta.glob('./ScheduleSlide.svelte', { query: '?raw', import: 'default', eager: true })
const source = Object.values(sources)[0] ?? ''

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

/** Flat rules of the component's <style>: [{ selectors: string[], decls: Map }]. */
function styleRules() {
  const css = (/<style>([\s\S]*?)<\/style>/.exec(source)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = []
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\s+/g, ' ').replace(/"/g, "'"))
    const decls = new Map()
    for (const part of m[2].split(';')) {
      const idx = part.indexOf(':')
      if (idx === -1) continue
      decls.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim().replace(/\s+/g, ' '))
    }
    rules.push({ selectors, decls })
  }
  return rules
}
const RULES = styleRules()
const scopeOf = (preset) => `:global([data-theme='${preset}'])`

/** The declared value of `prop` in an unthemed rule for exactly `target`. */
function base(target, prop) {
  let value
  for (const rule of RULES) {
    if (rule.selectors.includes(target) && rule.decls.has(prop)) value = rule.decls.get(prop)
  }
  return value
}

/** Every `selector | prop: value` the preset's scope declares, sorted. */
function themedDecls(preset) {
  const scope = `${scopeOf(preset)} `
  const out = []
  for (const rule of RULES) {
    for (const sel of rule.selectors.filter((s) => s.startsWith(scope))) {
      for (const [prop, value] of rule.decls) out.push(`${sel.slice(scope.length)} | ${prop}: ${value}`)
    }
  }
  return out.sort()
}

const NEXT = ".schedule__row[data-state='next']"
const EXPECTED = {
  vintage70: [
    '.schedule | background: var(--bc-plate-solid)',
    '.schedule__series | box-shadow: inset 0 -4px 0 var(--bc-accent)',
    '.schedule__heading | color: var(--bc-subhead)',
    `${NEXT} .schedule__marker | color: var(--bc-text-2)`,
  ].sort(),
  vintage80: [
    '.schedule | background: var(--bc-plate-solid)',
    '.schedule__series | background: var(--bc-header)',
    '.schedule__series | box-shadow: 0 0 0 6px var(--bc-header)',
    '.schedule__series | color: var(--bc-text-2)',
    '.schedule__heading | color: var(--bc-text-2)',
  ].sort(),
}

describe('the look under modern (rule 148)', () => {
  it.each([
    ['.schedule', 'background', 'var(--bc-board)'],
    ['.schedule', 'min-height', '100vh'],
    ['.schedule', 'display', 'flex'],
    ['.schedule', 'flex-direction', 'column'],
    ['.schedule', 'align-items', 'center'],
    ['.schedule', 'justify-content', 'center'],
    ['.schedule', 'text-transform', 'uppercase'],
    ['.schedule__logo', 'max-height', '15vh'],
    ['.schedule__logo', 'max-width', '60vw'],
    ['.schedule__logo', 'object-fit', 'contain'],
    ['.schedule__series', 'font-family', 'var(--bc-font-display)'],
    ['.schedule__series', 'font-size', 'var(--bc-size-name)'],
    ['.schedule', 'color', 'var(--bc-text)'],
    ['.schedule', 'font-family', 'var(--bc-font-ui)'],
    ['.schedule__heading', 'font-size', 'var(--bc-size-label)'],
    ['.schedule__heading', 'font-weight', 'var(--bc-weight-label)'],
    ['.schedule__heading', 'letter-spacing', 'var(--bc-track-label)'],
    ['.schedule__heading', 'color', 'var(--bc-text-3)'],
    ['.schedule__list', 'grid-auto-flow', 'column'],
    ['.schedule__list', 'grid-template-rows', 'repeat(var(--schedule-rows), auto)'],
    ['.schedule__row', 'min-height', 'var(--bc-row-standard)'],
    ['.schedule__row', 'column-gap', 'var(--bc-space-5)'],
    ['.schedule__number', 'font-family', 'var(--bc-font-mono)'],
    ['.schedule__track', 'font-family', 'var(--bc-font-display)'],
    ['.schedule__track', 'font-size', 'var(--bc-size-name)'],
    [".schedule__row[data-state='done']", 'color', 'var(--bc-text-3)'],
    [NEXT, 'box-shadow', 'inset 0 0 0 1px var(--bc-text-3)'],
    [`${NEXT} .schedule__marker`, 'color', 'var(--bc-accent)'],
  ])('%s has %s: %s', (target, prop, value) => {
    expect(base(target, prop)).toBe(value)
  })

  it('the date and the marker keep the interface face, and only a done row changes its colour', () => {
    expect(source, 'no routes/schedule/ScheduleSlide.svelte').not.toBe('')
    for (const cell of ['list', 'row', 'date', 'marker']) {
      expect(base(`.schedule__${cell}`, 'font-family'), cell).toBeUndefined()
    }
    const plain = ['list', 'row', 'number', 'date', 'track', 'marker'].map((c) => `.schedule__${c}`)
    for (const target of [...plain, ".schedule__row[data-state='upcoming']", NEXT]) {
      expect(base(target, 'color'), target).toBeUndefined()
    }
  })

  it('cuts no text: nothing clips or stays on one line', () => {
    expect(source, 'no routes/schedule/ScheduleSlide.svelte').not.toBe('')
    expect(source).not.toMatch(/text-overflow|white-space:\s*nowrap|overflow:\s*(hidden|clip)/)
  })
})

describe('the look under the vintage presets (rules 149 and 150)', () => {
  it.each(['vintage70', 'vintage80'])('%s declares exactly its own rules', (preset) => {
    expect(themedDecls(preset)).toEqual(EXPECTED[preset])
  })

  it('names the accent only in the 70s series rule and the base next marker', () => {
    const accent = RULES.filter((r) => [...r.decls.values()].some((v) => v.includes('--bc-accent')))
    expect(accent.map((r) => r.selectors.join(', ')).sort()).toEqual(
      [`${NEXT} .schedule__marker`, `${scopeOf('vintage70')} .schedule__series`].sort(),
    )
  })
})

describe('no entrance (rule 147)', () => {
  it('has no CSS transition or animation and no Svelte transition directive', () => {
    expect(source, 'no routes/schedule/ScheduleSlide.svelte').not.toBe('')
    expect(source).not.toMatch(/@keyframes/)
    expect(source).not.toMatch(/(^|[;{\s])(transition|animation)(-[a-z-]+)?\s*:/m)
    expect(source).not.toMatch(/\s(transition|in|out):[a-zA-Z]/)
  })
})

describe('every styled selector names an element the slide draws', () => {
  it('renders /schedule and finds each target', async () => {
    window.history.replaceState({}, '', '/schedule?profile=p')
    const profile = {
      slides: {
        series: 'GT World Cup',
        logo: '/logos/a.png',
        schedule: [{ date: '7 Mar', track: 'Monza' }, { date: '14 Apr', track: 'Spa' }],
        scheduleNext: 2,
      },
    }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => structuredClone(profile) })))
    const { container } = render(App)
    for (let i = 0; i < 6; i++) await tick()
    flushSync()
    const slide = container.querySelector('[data-testid="schedule-slide"]')
    expect(slide, '/schedule renders no schedule slide').not.toBeNull()
    const targets = new Set([
      ...[...EXPECTED.vintage70, ...EXPECTED.vintage80].map((d) => d.split(' | ')[0]),
      ...['logo', 'list', 'number', 'date', 'track'].map((p) => `.schedule__${p}`),
      ".schedule__row[data-state='done']",
    ])
    for (const target of targets) {
      expect(slide.matches(target) || slide.querySelector(target), `no element matches ${target}`).toBeTruthy()
    }
  })
})
