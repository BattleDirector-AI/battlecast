/* Per-widget text size in /all (#188, #480): overlay-config.md rules 39 and 39a, ADR 0043.
 *
 * happy-dom does no layout and resolves no CSS custom properties, so the rendered font
 * size cannot be measured here. What /all owns, and what this asserts, is the per-slot
 * redeclaration of every `--bc-size-*` type token at base × scale, and (above 130) of the five
 * row-height tokens at base × row factor (the same per-slot override `plateAlpha` uses). The
 * base values are read from typography.css and spacing.css themselves, so a future base-size
 * change cannot make this test lie.
 *
 * The how/ note (config-editor.md, "Text size") also requires this file to check the base maps
 * typeScale.js mirrors: `TYPE_SIZE_TOKENS` (typography.css) and the row-height map
 * `ROW_HEIGHT_TOKENS` (spacing.css). Imported as a namespace so a missing export fails only
 * its own test.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import AllView from './AllView.svelte'
import { normalizeConfig } from '../../lib/overlayConfig.js'
import * as typeScale from '../../design/typeScale.js'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import closeBattle from '../../../../spec/v1/fixtures/race-close-battle.json'

afterEach(() => cleanup())

// Read from disk: a `?raw` CSS import comes back empty under vitest's CSS handling.
const tokenFile = (name) =>
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'design', 'tokens', name), 'utf8')
const typography = tokenFile('typography.css')
const spacing = tokenFile('spacing.css')

/** Every `--bc-size-*: <n>px` token declared in typography.css, as { name: px }. */
const SIZE_TOKENS = Object.fromEntries(
  [...typography.matchAll(/(--bc-size-[a-z-]+)\s*:\s*([\d.]+)px/g)].map((m) => [m[1], Number(m[2])]),
)

/** The five row-height tokens rule 39a names, with their base px read from spacing.css. */
const ROW_NAMES = ['--bc-row-standard', '--bc-row-compact', '--bc-row-grouped', '--bc-group-header', '--bc-widget-header']
const ROW_TOKENS = Object.fromEntries(
  ROW_NAMES.map((name) => {
    const m = new RegExp(`${name}\\s*:\\s*([\\d.]+)px`).exec(spacing)
    return [name, m ? Number(m[1]) : NaN]
  }),
)

const round2 = (x) => Math.round(x * 100) / 100

/** Tokens rule 39a must never put on a slot: spacing and widget dimensions stay as they are. */
const UNTOUCHED = ['--bc-space-1', '--bc-space-2', '--bc-space-4', '--bc-tower-width', '--bc-battle-width', '--bc-classbar']

const slotStyle = (container, key) =>
  container.querySelector(`[data-testid="widget-${key}"]`).style

const renderAt = (widgets) =>
  render(AllView, { snapshot: closeBattle, config: normalizeConfig({ widgets }) }).container

describe('AllView — token files the slot overrides mirror', () => {
  it('finds the type-size tokens it scales', () => {
    expect(Object.keys(SIZE_TOKENS).length).toBeGreaterThanOrEqual(10)
    expect(SIZE_TOKENS['--bc-size-name']).toBe(22)
  })

  it('finds all five row-height tokens in spacing.css', () => {
    for (const name of ROW_NAMES) expect(ROW_TOKENS[name], name).toBeGreaterThan(0)
    expect(ROW_TOKENS['--bc-row-standard']).toBe(44)
  })

  it('typeScale.js TYPE_SIZE_TOKENS agrees with typography.css', () => {
    expect({ ...typeScale.TYPE_SIZE_TOKENS }).toEqual(SIZE_TOKENS)
  })

  it('typeScale.js ROW_HEIGHT_TOKENS agrees with spacing.css (exactly the five row tokens)', () => {
    expect(typeScale.ROW_HEIGHT_TOKENS, 'typeScale.js exports no ROW_HEIGHT_TOKENS map').toBeTruthy()
    expect({ ...typeScale.ROW_HEIGHT_TOKENS }).toEqual(ROW_TOKENS)
  })
})

describe('AllView — per-widget text size (rule 39a)', () => {
  it.each([115, 130, 135, 170, 200])(
    'at %d redeclares every --bc-size-* token on that slot at base × scale',
    (percent) => {
      const style = slotStyle(renderAt({ tower: { textScale: percent } }), 'tower')
      for (const [name, base] of Object.entries(SIZE_TOKENS)) {
        const value = style.getPropertyValue(name)
        expect(value, `${name} not redeclared on the tower slot`).toMatch(/px$/)
        expect(parseFloat(value), name).toBeCloseTo(round2((base * percent) / 100), 2)
      }
    },
  )

  it('older profiles keep their text size: larger renders as 130', () => {
    const style = slotStyle(renderAt({ tower: { textScale: 'larger' } }), 'tower')
    expect(parseFloat(style.getPropertyValue('--bc-size-name'))).toBeCloseTo(22 * 1.3, 2)
  })

  it('at 200 the name token is 44px and the standard row is 67.69px', () => {
    const style = slotStyle(renderAt({ tower: { textScale: 200 } }), 'tower')
    expect(style.getPropertyValue('--bc-size-name')).toBe('44px')
    expect(style.getPropertyValue('--bc-row-standard')).toBe('67.69px')
  })

  it.each([135, 160, 200])('at %d redeclares all five row tokens at base × (scale ÷ 1.3)', (percent) => {
    const style = slotStyle(renderAt({ tower: { textScale: percent } }), 'tower')
    const rowFactor = percent / 100 / 1.3
    for (const [name, base] of Object.entries(ROW_TOKENS)) {
      const value = style.getPropertyValue(name)
      expect(value, `${name} not redeclared on the tower slot at ${percent}`).toMatch(/px$/)
      expect(parseFloat(value), name).toBeCloseTo(round2(base * rowFactor), 2)
    }
  })

  it.each([105, 115, 130])('at %d the rows keep their base height: no row token on the slot', (percent) => {
    const style = slotStyle(renderAt({ tower: { textScale: percent } }), 'tower')
    for (const name of ROW_NAMES) expect(style.getPropertyValue(name), name).toBe('')
  })

  it('at 200 no spacing or dimension token is redeclared on the slot', () => {
    const style = slotStyle(renderAt({ tower: { textScale: 200 } }), 'tower')
    for (const name of UNTOUCHED) expect(style.getPropertyValue(name), name).toBe('')
  })

  it('scales only the widget it is set on, text and rows alike', () => {
    const container = renderAt({ battle: { textScale: 200 } })
    expect(slotStyle(container, 'battle').getPropertyValue('--bc-size-battle-name'))
      .toBe(`${round2(SIZE_TOKENS['--bc-size-battle-name'] * 2)}px`)
    expect(slotStyle(container, 'battle').getPropertyValue('--bc-row-standard')).toBe('67.69px')
    expect(slotStyle(container, 'tower').getPropertyValue('--bc-size-name')).toBe('')
    expect(slotStyle(container, 'tower').getPropertyValue('--bc-row-standard')).toBe('')
  })

  it('100 redeclares nothing, so the widget renders exactly as without the knob', () => {
    const container = renderAt({ tower: { textScale: 100 }, battle: {} })
    for (const key of ['tower', 'battle']) {
      const style = slotStyle(container, key)
      for (const name of [...Object.keys(SIZE_TOKENS), ...ROW_NAMES]) {
        expect(style.getPropertyValue(name), `${key} ${name}`).toBe('')
      }
    }
  })

  it('changes tokens only: the slot keeps its configured geometry at 200', () => {
    const cfg = normalizeConfig({ widgets: { tower: { textScale: 200, w: 400, h: 900 } } })
    const { container } = render(AllView, { snapshot: closeBattle, config: cfg })
    const style = slotStyle(container, 'tower')
    expect(style.width).toBe('400px')
    expect(style.height).toBe('900px')
  })
})
