import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'

/* A preview drag or resize at a text size other than 100 is ONE edit (overlay-config.md rule 41c):
 * the remembered 100 geometry (`textScaleOrigin`) is moved by comparing the widget with
 * where the drag began, not with the previous pointermove, so a drag that comes back to its
 * start leaves the origin as it was. Driven through real pointer events on the preview handles;
 * the outcome is read from the x/w inputs after returning the widget to 100. */
vi.mock('../../lib/configApi.js', () => ({
  serverAvailable: vi.fn(async () => true),
  listProfiles: vi.fn(async () => []),
  listLogos: vi.fn(async () => []),
  getProfile: vi.fn(),
  saveProfile: vi.fn(async () => ({ saved: true })),
  uploadLogo: vi.fn(),
  deleteLogo: vi.fn(async () => true),
  deleteProfile: vi.fn(async () => true),
}))

import ConfigPage from './ConfigPage.svelte'
import { FakeEventSource } from '../../lib/testing/fakeEventSource.js'

beforeEach(() => {
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function settle() {
  for (let i = 0; i < 5; i++) await tick()
}

const input = (c, field) => c.querySelector(`[data-testid="${field}-tower"]`)
const value = (c, field) => Number(input(c, field).value)

async function type(c, field, v) {
  await fireEvent.input(input(c, field), { target: { value: String(v) } })
  await fireEvent.change(input(c, field)) // a typed value applies on commit (rule 44)
  await tick()
}

/** Move the tower's text-size slider to `size` (one `input`, rule 40). */
async function pick(c, size) {
  const slider = c.querySelector('[data-testid="text-scale-tower"]')
  expect(slider, 'no text-size slider for the tower').toBeTruthy()
  await fireEvent.input(slider, { target: { value: String(size) } })
  await tick()
}

/** The preview's screen→canvas scale, read from the canvas transform so the pointer offsets
 *  below land on exact canvas pixels whatever the editor's fit computes. */
function previewScale(c) {
  const m = /scale\(([\d.]+)\)/.exec(c.querySelector('.preview__canvas').style.transform)
  expect(m, 'preview canvas has no scale transform').toBeTruthy()
  return Number(m[1])
}

/** Press on `target`, move through each [dx, dy] (canvas pixels from the press point), then
 *  release — one drag, one pointermove per step. */
async function drag(c, target, steps) {
  const s = previewScale(c)
  await fireEvent.pointerDown(target, { clientX: 0, clientY: 0 })
  for (const [dx, dy] of steps) {
    await fireEvent.pointerMove(window, { buttons: 1, clientX: dx * s, clientY: dy * s })
    await tick()
  }
  await fireEvent.pointerUp(window, { clientX: 0, clientY: 0 })
  await tick()
}

const moveHandle = (c) => c.querySelector('[data-testid="handle-tower"]')
const resizeHandle = (c) => c.querySelector('[data-testid="resize-tower"]')

/** The tower at x 1500, w 380, then 130: 494 wide, kept on canvas at x 1426. */
async function edgeTowerAt130() {
  const { container } = render(ConfigPage)
  await settle()
  await type(container, 'x', 1500)
  await type(container, 'w', 380)
  await pick(container, 130)
  expect(value(container, 'x')).toBe(1426)
  expect(value(container, 'w')).toBe(494)
  return container
}

describe('a preview drag away from 100 is one edit (rule 41c)', () => {
  it('dragging away and back in one drag keeps the origin: 100 lands at x 1500', async () => {
    const c = await edgeTowerAt130()
    await drag(c, moveHandle(c), [[-10, 0], [-20, 0], [-10, 0], [0, 0]])
    expect(value(c, 'x')).toBe(1426)
    await pick(c, 100)
    expect(value(c, 'x')).toBe(1500)
    expect(value(c, 'w')).toBe(380)
  })

  it('away and back horizontally with a vertical move still keeps the origin x', async () => {
    const c = await edgeTowerAt130()
    const y0 = value(c, 'y')
    await drag(c, moveHandle(c), [[-30, 10], [0, 20]])
    expect(value(c, 'y')).toBe(y0 + 20)
    await pick(c, 100)
    expect(value(c, 'x')).toBe(1500)
    expect(value(c, 'y')).toBe(y0 + 20)
  })

  it('resizing narrower and back in one drag keeps the origin width', async () => {
    const { container: c } = render(ConfigPage)
    await settle()
    await type(c, 'x', 0)
    await type(c, 'w', 1600)
    await pick(c, 130) // 2080, capped at the 1920 canvas
    expect(value(c, 'w')).toBe(1920)
    await drag(c, resizeHandle(c), [[-12, 0], [-40, 0], [0, 0]])
    expect(value(c, 'w')).toBe(1920)
    await pick(c, 100)
    expect(value(c, 'w')).toBe(1600)
  })

  it('a drag that ends somewhere else moves the origin to where it ended', async () => {
    const c = await edgeTowerAt130()
    await drag(c, moveHandle(c), [[-12, 0], [-50, 0], [-30, 0]])
    expect(value(c, 'x')).toBe(1396)
    await pick(c, 100)
    expect(value(c, 'x')).toBe(1396)
  })

  it('two separate drags are two edits: away, release, back, release moves the origin to 1426', async () => {
    const c = await edgeTowerAt130()
    await drag(c, moveHandle(c), [[-12, 0]])
    await drag(c, moveHandle(c), [[12, 0]])
    expect(value(c, 'x')).toBe(1426)
    await pick(c, 100)
    expect(value(c, 'x')).toBe(1426)
  })
})

describe('a preview resize of the height above 130 is one edit too (rules 41a, 41c)', () => {
  /** The default tower at 200: 800 wide, h 1385 capped at 1080, y moved to 0; origin h 900, y 24. */
  async function towerAt200() {
    const { container } = render(ConfigPage)
    await settle()
    await pick(container, 200)
    expect(value(container, 'h')).toBe(1080)
    expect(value(container, 'y')).toBe(0)
    return container
  }

  it('shorter and back in one drag keeps the origin height: 100 lands at 900 × y 24', async () => {
    const c = await towerAt200()
    await drag(c, resizeHandle(c), [[0, -40], [0, -100], [0, 0]])
    expect(value(c, 'h')).toBe(1080)
    await pick(c, 100)
    expect(value(c, 'h')).toBe(900)
    expect(value(c, 'y')).toBe(24)
  })

  it('a resize that ends shorter moves the origin height to h ÷ (2 ÷ 1.3)', async () => {
    const c = await towerAt200()
    await drag(c, resizeHandle(c), [[0, -40], [0, -100]])
    expect(value(c, 'h')).toBe(980)
    await pick(c, 100)
    expect(value(c, 'h')).toBe(637) // round(980 × 1.3 ÷ 2)
    expect(value(c, 'y')).toBe(24) // a resize moves no y of the origin
  })
})
