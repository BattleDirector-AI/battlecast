/* The Intro slide's look per preset and its lack of an entrance — widgets.md rules 155–158,
 * ADR 0045, how/renderer.md "Intro slide". The rules are read from the component source, as
 * EventSlide.vintage.test.js does: happy-dom applies no stylesheet. The last block renders
 * `/intro` and checks that every styled selector names an element the slide draws. */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { tick, flushSync } from 'svelte'
import App from '../../App.svelte'

const sources = import.meta.glob('./IntroSlide.svelte', { query: '?raw', import: 'default', eager: true })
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

const EXPECTED = {
  vintage70: [
    '.intro | background: var(--bc-plate-solid)',
    '.intro__series | box-shadow: inset 0 -4px 0 var(--bc-accent)',
    '.intro__heading | color: var(--bc-subhead)',
  ].sort(),
  vintage80: [
    '.intro | background: var(--bc-plate-solid)',
    '.intro__series | background: var(--bc-header)',
    '.intro__series | box-shadow: 0 0 0 6px var(--bc-header)',
    '.intro__series | color: var(--bc-text-2)',
    '.intro__heading | color: var(--bc-text-2)',
  ].sort(),
}

describe('the look under modern (rule 156)', () => {
  it.each([
    ['.intro', 'background', 'var(--bc-board)'],
    ['.intro', 'min-height', '100vh'],
    ['.intro', 'display', 'flex'],
    ['.intro', 'flex-direction', 'column'],
    ['.intro', 'align-items', 'center'],
    ['.intro', 'justify-content', 'center'],
    ['.intro', 'text-transform', 'uppercase'],
    ['.intro__logo', 'max-height', '15vh'],
    ['.intro__logo', 'max-width', '60vw'],
    ['.intro__logo', 'object-fit', 'contain'],
    ['.intro__series', 'font-family', 'var(--bc-font-display)'],
    ['.intro__series', 'font-size', 'var(--bc-size-name)'],
    ['.intro', 'color', 'var(--bc-text)'],
    ['.intro', 'font-family', 'var(--bc-font-ui)'],
    ['.intro__heading', 'font-size', 'var(--bc-size-label)'],
    ['.intro__heading', 'font-weight', 'var(--bc-weight-label)'],
    ['.intro__heading', 'letter-spacing', 'var(--bc-track-label)'],
    ['.intro__heading', 'color', 'var(--bc-text-3)'],
    ['.intro__person', 'display', 'grid'],
    ['.intro__person', 'grid-template-columns', 'minmax(0, 1fr) minmax(0, 1fr)'],
    ['.intro__person', 'column-gap', 'var(--bc-space-5)'],
    ['.intro__person', 'min-height', 'var(--bc-row-standard)'],
    ['.intro__role', 'text-align', 'right'],
    ['.intro__role', 'color', 'var(--bc-text-3)'],
    ['.intro__name', 'text-align', 'left'],
    ['.intro__name', 'font-family', 'var(--bc-font-display)'],
    ['.intro__name', 'font-size', 'var(--bc-size-name)'],
  ])('%s has %s: %s', (target, prop, value) => {
    expect(base(target, prop)).toBe(value)
  })

  it('the role keeps the interface face, and the name keeps the text colour', () => {
    expect(source, 'no routes/intro/IntroSlide.svelte').not.toBe('')
    for (const cell of ['crew', 'person', 'role']) {
      expect(base(`.intro__${cell}`, 'font-family'), cell).toBeUndefined()
    }
    for (const cell of ['crew', 'person', 'name']) {
      expect(base(`.intro__${cell}`, 'color'), cell).toBeUndefined()
    }
  })

  it('cuts no text: nothing clips or stays on one line', () => {
    expect(source, 'no routes/intro/IntroSlide.svelte').not.toBe('')
    expect(source).not.toMatch(/text-overflow|white-space:\s*nowrap|overflow:\s*(hidden|clip)/)
  })
})

describe('the look under the vintage presets (rules 157 and 158)', () => {
  it.each(['vintage70', 'vintage80'])('%s declares exactly its own rules', (preset) => {
    expect(themedDecls(preset)).toEqual(EXPECTED[preset])
  })

  it('names the accent only in the 70s series rule', () => {
    const accent = RULES.filter((r) => [...r.decls.values()].some((v) => v.includes('--bc-accent')))
    expect(accent.map((r) => r.selectors.join(', '))).toEqual([`${scopeOf('vintage70')} .intro__series`])
  })
})

describe('no entrance (rule 155)', () => {
  it('has no CSS transition or animation and no Svelte transition directive', () => {
    expect(source, 'no routes/intro/IntroSlide.svelte').not.toBe('')
    expect(source).not.toMatch(/@keyframes/)
    expect(source).not.toMatch(/(^|[;{\s])(transition|animation)(-[a-z-]+)?\s*:/m)
    expect(source).not.toMatch(/\s(transition|in|out):[a-zA-Z]/)
  })
})

describe('every styled selector names an element the slide draws', () => {
  it('renders /intro and finds each target', async () => {
    window.history.replaceState({}, '', '/intro?profile=p')
    const profile = {
      slides: {
        series: 'GT World Cup',
        logo: '/logos/a.png',
        crew: [{ role: 'Host', name: 'Ana Ruiz' }],
      },
    }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => structuredClone(profile) })))
    const { container } = render(App)
    for (let i = 0; i < 6; i++) await tick()
    flushSync()
    const slide = container.querySelector('[data-testid="intro-slide"]')
    expect(slide, '/intro renders no intro slide').not.toBeNull()
    const targets = new Set([
      ...[...EXPECTED.vintage70, ...EXPECTED.vintage80].map((d) => d.split(' | ')[0]),
      ...['logo', 'crew', 'person', 'role', 'name'].map((p) => `.intro__${p}`),
    ])
    for (const target of targets) {
      expect(slide.matches(target) || slide.querySelector(target), `no element matches ${target}`).toBeTruthy()
    }
  })
})
