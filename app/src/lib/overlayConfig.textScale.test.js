import { describe, it, expect } from 'vitest'
import { normalizeConfig, WIDGET_KEYS } from './overlayConfig.js'

// `textScale` — per-widget text size in percent, 100 to 200 in steps of 5
// (overlay-config.md rule 39, ADR 0043; was three presets, ADR 0015).
const scale = (v) =>
  normalizeConfig({ widgets: { tower: { textScale: v } } }).widgets.tower.textScale

describe('normalizeConfig — textScale (#188, #480)', () => {
  it('defaults every widget to 100', () => {
    const cfg = normalizeConfig({})
    for (const key of WIDGET_KEYS) expect(cfg.widgets[key].textScale, key).toBe(100)
  })

  it.each([
    ['normal', 100],
    ['large', 115],
    ['larger', 130],
  ])('maps the older text size %j to %d', (preset, percent) => {
    expect(scale(preset)).toBe(percent)
  })

  it.each([100, 105, 135, 175, 200])('keeps the step %d as it is', (n) => {
    expect(scale(n)).toBe(n)
  })

  it.each([
    [137, 135],
    [138, 140],
    [102.4, 100],
    [183.3, 185],
  ])('rounds %d to the nearest step of 5: %d', (n, step) => {
    expect(scale(n)).toBe(step)
  })

  it.each([
    [137.5, 140],
    [102.5, 105],
    [147.5, 150],
  ])('rounds the half-way value %d up to %d', (n, step) => {
    expect(scale(n)).toBe(step)
  })

  it.each([
    [40, 100],
    [0, 100],
    [-50, 100],
    [97.4, 100],
    [250, 200],
    [202, 200],
    [10000, 200],
  ])('clamps %d into 100..200: %d', (n, clamped) => {
    expect(scale(n)).toBe(clamped)
  })

  it.each([
    ['137', 135],
    [' 150 ', 150],
    ['137.5', 140],
    ['1e2', 100],
    ['0x96', 150],
    ['250', 200],
    ['40', 100],
  ])('reads the numeric string %j as a number (rule 6), then steps and clamps it: %d', (s, n) => {
    expect(scale(s)).toBe(n)
  })

  it.each([
    ['true', true],
    ['false', false],
    ['null', null],
    ['an object', {}],
    ['an array, though Number([130]) is 130', [130]],
    ['an unknown word', 'huge'],
    ['an older size in a different case', 'Large'],
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['a number followed by junk', '130abc'],
    ['a unit suffix', '130%'],
    ["'Infinity'", 'Infinity'],
    ['Infinity', Infinity],
    ['NaN', NaN],
  ])('replaces %s with 100', (_label, value) => {
    expect(scale(value)).toBe(100)
  })

  it('stores a whole number, never a string', () => {
    const v = scale('145')
    expect(v).toBe(145)
    expect(typeof v).toBe('number')
  })

  it('never touches geometry: a hand-set w survives any textScale', () => {
    const cfg = normalizeConfig({ widgets: { tower: { textScale: 130, w: 380 } } })
    expect(cfg.widgets.tower.w).toBe(380)
    expect(cfg.widgets.tower.textScale).toBe(130)
  })

  it('a normalized config normalizes to itself (no drift on reload)', () => {
    const once = normalizeConfig({ widgets: { tower: { textScale: 137.5 }, battle: { textScale: 'larger' } } })
    const twice = normalizeConfig(JSON.parse(JSON.stringify(once)))
    expect(twice.widgets.tower.textScale).toBe(140)
    expect(twice.widgets.battle.textScale).toBe(130)
  })
})
