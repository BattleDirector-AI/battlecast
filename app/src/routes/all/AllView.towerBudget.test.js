/* The tower's row budget follows the row heights of its slot (tower-overflow.md rule 2a,
 * overlay-config.md rule 39a, #480 review F1).
 *
 * happy-dom resolves no custom properties, so `getComputedStyle` on the tower root is stubbed to
 * resolve `--bc-row-standard` and `--bc-widget-header` as a browser would: from the inline value
 * on the nearest widget slot when the slot declares one, else from the base tokens in
 * spacing.css (44 / 38). Everything else (the root border, which happy-dom leaves unmeasurable,
 * so the tower's 1px-per-edge fallback applies) comes from the real computed style.
 *
 * The stub only stands in for CSS resolution. What is under test is that the tower measures
 * again when its slot's tokens change without a remount (a live profile reload, the /config
 * preview), and recalculates how many rows it shows.
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { tick } from 'svelte'
import AllView from './AllView.svelte'
import { normalizeConfig } from '../../lib/overlayConfig.js'

const BASE = { '--bc-row-standard': 44, '--bc-widget-header': 38 }

// A 12-car race: more cars than any budget below, so the budget decides the row count.
const field = {
  schemaVersion: '1',
  mode: 'race',
  vehicles: Array.from({ length: 12 }, (_, i) => ({
    slot_id: `car-${i + 1}`,
    driver_name: `D${i + 1}`,
    position: i + 1,
    gap_to_leader: i === 0 ? 0 : i,
  })),
  subject: {},
  relationship: {},
}

let original
beforeEach(() => {
  original = window.getComputedStyle
  window.getComputedStyle = function getComputedStyle(el, ...rest) {
    const real = original.call(window, el, ...rest)
    if (!el?.matches?.('[data-testid="standings-tower"]')) return real
    const slot = el.closest('.widget-slot')
    return new Proxy(real, {
      get(target, prop) {
        if (prop === 'getPropertyValue') {
          return (name) => {
            if (!(name in BASE)) return target.getPropertyValue(name)
            const own = slot?.style.getPropertyValue(name)
            return own ? own : `${BASE[name]}px`
          }
        }
        const value = Reflect.get(target, prop, target)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
  }
})

afterEach(() => {
  cleanup()
  window.getComputedStyle = original
})

async function settle() {
  for (let i = 0; i < 5; i++) await tick()
}

const rowCount = (container) => container.querySelectorAll('[data-testid="tower-row"]').length

/** The tower's budget (tower-overflow.md rules 2-3): chrome = header + root borders (1px each),
 *  each row costs its height + a 1px divider. */
const budget = (h, header, row) => Math.floor((h - (header + 2)) / (row + 1))

const config = (textScale) =>
  normalizeConfig({
    widgets: {
      tower: { x: 24, y: 24, w: 400, h: 300, textScale, cycle: { enabled: false } },
    },
  })

describe('AllView — the tower row budget follows its slot row heights (tower-overflow rule 2a)', () => {
  it('at 100 the budget uses the 44px rows and the 38px header: h 300 shows 5 rows', async () => {
    const { container } = render(AllView, { snapshot: field, config: config(100) })
    await settle()
    expect(budget(300, 38, 44)).toBe(5)
    expect(rowCount(container)).toBe(5)
  })

  it('mounted at 200, the budget uses the scaled rows: h 300 shows 3 rows', async () => {
    const { container } = render(AllView, { snapshot: field, config: config(200) })
    await settle()
    // At 200 the slot declares 67.69px rows and a 58.46px header (rule 39a).
    expect(budget(300, 58.46, 67.69)).toBe(3)
    expect(rowCount(container)).toBe(3)
  })

  it('a change from 100 to 200 without a remount measures again: 5 rows become 3', async () => {
    const view = render(AllView, { snapshot: field, config: config(100) })
    await settle()
    expect(rowCount(view.container)).toBe(5)

    await view.rerender({ config: config(200) })
    await settle()
    // Same tower element: this is a live change, not a remount.
    expect(rowCount(view.container)).toBe(budget(300, 58.46, 67.69))
  })

  it('a change back from 200 to 100 without a remount measures again: 3 rows become 5', async () => {
    const view = render(AllView, { snapshot: field, config: config(200) })
    await settle()
    await view.rerender({ config: config(100) })
    await settle()
    expect(rowCount(view.container)).toBe(5)
  })
})
