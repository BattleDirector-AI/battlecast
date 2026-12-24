import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'

/* When a preview drag ends (overlay-config.md rule 41d): on release, on `pointercancel`, on a
 * text-size change, and when a profile load replaces the whole config. After it ends, a
 * further pointer step must change nothing, so the drag-start geometry and `textScaleOrigin`
 * (rule 41c) are never written back over what the text-size change or the load produced. Driven
 * through real pointer events on the preview handles; the outcome is read from the config the
 * editor exports, not just from the x/w fields. */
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
import * as api from '../../lib/configApi.js'

beforeEach(() => {
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function settle() {
  for (let i = 0; i < 5; i++) await tick()
}

const input = (c, field, key = 'tower') => c.querySelector(`[data-testid="${field}-${key}"]`)
const value = (c, field) => Number(input(c, field).value)

async function type(c, field, v) {
  await fireEvent.input(input(c, field), { target: { value: String(v) } })
  await fireEvent.change(input(c, field)) // a typed value applies on commit (rule 44)
  await tick()
}

/** Move a widget's text-size slider to `size` (one `input`, rule 40). */
async function pick(c, size, key = 'tower') {
  const slider = input(c, 'text-scale', key)
  expect(slider, `no text-size slider for ${key}`).toBeTruthy()
  await fireEvent.input(slider, { target: { value: String(size) } })
  await tick()
}

/** The preview's screen→canvas scale, so pointer offsets land on exact canvas pixels. */
function previewScale(c) {
  const m = /scale\(([\d.]+)\)/.exec(c.querySelector('.preview__canvas').style.transform)
  expect(m, 'preview canvas has no scale transform').toBeTruthy()
  return Number(m[1])
}

// Pointer steps, in canvas pixels from the press point (the press is always at 0, 0).
const down = (c) => fireEvent.pointerDown(moveHandle(c), { clientX: 0, clientY: 0 })
async function moveTo(c, dx, dy = 0) {
  const s = previewScale(c)
  await fireEvent.pointerMove(window, { buttons: 1, clientX: dx * s, clientY: dy * s })
  await tick()
}
async function up() {
  await fireEvent.pointerUp(window, { clientX: 0, clientY: 0 })
  await tick()
}

const moveHandle = (c) => c.querySelector('[data-testid="handle-tower"]')

/** The config Export JSON writes — the stored result, not the field text. */
async function exported(c) {
  let text = null
  vi.stubGlobal(
    'Blob',
    class {
      constructor(parts) {
        text = String(parts[0])
      }
    },
  )
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:captured')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  await fireEvent.click(c.querySelector('[data-testid="export"]'))
  expect(text, 'Export wrote nothing').toBeTruthy()
  return JSON.parse(text)
}

/** The tower at x 1500, w 380, then 130: 494 wide, kept on canvas at x 1426,
 *  origin { x: 1500, y: 24, w: 380, h: 900 }. */
async function edgeTowerAt130(c) {
  await type(c, 'x', 1500)
  await type(c, 'w', 380)
  await pick(c, 130)
  expect(value(c, 'x')).toBe(1426)
  expect(value(c, 'w')).toBe(494)
}

async function mount() {
  const { container } = render(ConfigPage)
  await settle()
  return container
}

describe('a text-size change ends a live drag (rule 41d)', () => {
  it('130 → 100 → 115 while the pointer is held keeps the new origin; later steps move nothing', async () => {
    const c = await mount()
    await edgeTowerAt130(c)
    await down(c)
    await moveTo(c, -30) // x 1396; as one rule 41c edit the origin x is now 1396
    expect(value(c, 'x')).toBe(1396)

    // Pointer still held: the slider keeps focus, so arrow keys can walk the sizes.
    await pick(c, 100) // origin restored: x 1396, w 380
    await pick(c, 115) // fresh origin { x: 1396, y: 24, w: 380, h: 900 }; w 437
    expect(value(c, 'x')).toBe(1396)
    expect(value(c, 'w')).toBe(437)

    // The drag ended at the text-size change: these steps must not move the tower, nor write the
    // drag-start widget's origin ({ x: 1500, y: 24, w: 380, h: 900 } at 130) back over the new one.
    // Checked right after the step too, so re-copying the widget and dragging on does not pass.
    await moveTo(c, -40)
    expect(value(c, 'x')).toBe(1396)
    await moveTo(c, 0)
    await up()

    const tower = (await exported(c)).widgets.tower
    expect(tower.textScale).toBe(115)
    expect(tower.x).toBe(1396)
    expect(tower.w).toBe(437)
    expect(tower.textScaleOrigin).toEqual({ x: 1396, y: 24, w: 380, h: 900 })
  })

  it('changing another widget\'s text size also ends the drag of the tower', async () => {
    const c = await mount()
    await type(c, 'x', 600)
    await down(c)
    await moveTo(c, -20)
    expect(value(c, 'x')).toBe(580)

    await pick(c, 115, 'battle')
    await moveTo(c, -50)
    await up()

    const cfg = await exported(c)
    expect(cfg.widgets.tower.x).toBe(580)
    expect(cfg.widgets.battle.textScale).toBe(115)
  })

  it('the next drag after the text-size change works normally, from where the tower is then', async () => {
    const c = await mount()
    await edgeTowerAt130(c)
    await down(c)
    await moveTo(c, -30)
    await pick(c, 115) // 130 → 115 from the origin { x: 1396, w: 380 }: w 437
    await up()
    expect(value(c, 'x')).toBe(1396)

    await down(c)
    await moveTo(c, -26)
    await up()

    const tower = (await exported(c)).widgets.tower
    expect(tower.x).toBe(1370)
    expect(tower.w).toBe(437)
    expect(tower.textScaleOrigin).toEqual({ x: 1370, y: 24, w: 380, h: 900 })
  })
})

describe('a profile load ends a live drag (rule 41d)', () => {
  // An older profile: the preset string and the { x, w } origin normalize to 115 and
  // { x, y, w, h } on load (rules 39, 41b).
  const LOADED = {
    configVersion: '1',
    name: 'pit-wall',
    widgets: {
      tower: { visible: true, x: 100, y: 200, w: 437, h: 600, textScale: 'large', textScaleOrigin: { x: 100, w: 380 } },
    },
  }

  /** A getProfile that resolves only when the test says so — the async load "finishing". */
  function deferredProfile() {
    let resolve
    vi.mocked(api.getProfile).mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r
        }),
    )
    return (profile) => resolve(profile)
  }

  async function requestLoad(c) {
    await fireEvent.change(c.querySelector('[data-testid="load"]'), { target: { value: 'pit-wall' } })
    await tick()
  }

  async function mountWithProfile() {
    vi.mocked(api.listProfiles).mockResolvedValue(['pit-wall'])
    return mount()
  }

  function expectLoadedTower(tower) {
    expect(tower.x).toBe(100)
    expect(tower.y).toBe(200)
    expect(tower.w).toBe(437)
    expect(tower.h).toBe(600)
    expect(tower.textScale).toBe(115)
    expect(tower.textScaleOrigin).toEqual({ x: 100, y: 200, w: 380, h: 600 })
  }

  it('a load that finishes while the pointer is held: later steps never write the old geometry onto the loaded widget', async () => {
    const c = await mountWithProfile()
    const finish = deferredProfile()
    await edgeTowerAt130(c)
    await down(c)
    await moveTo(c, -30)
    expect(value(c, 'x')).toBe(1396)

    await requestLoad(c)
    finish(LOADED)
    await settle()
    expect(value(c, 'x')).toBe(100) // the load landed

    await moveTo(c, -40)
    await up()

    const cfg = await exported(c)
    expect(cfg.name).toBe('pit-wall')
    expectLoadedTower(cfg.widgets.tower)
  })

  it('a drag started after the load was requested ends when the profile arrives', async () => {
    const c = await mountWithProfile()
    const finish = deferredProfile()
    await edgeTowerAt130(c)
    await requestLoad(c) // still loading
    await down(c)
    await moveTo(c, -30)
    expect(value(c, 'x')).toBe(1396) // the drag is live before the profile arrives

    finish(LOADED)
    await settle()
    await moveTo(c, -40)
    await up()

    expectLoadedTower((await exported(c)).widgets.tower)
  })

  it('a load that fails replaces nothing and leaves the drag live', async () => {
    const c = await mountWithProfile()
    let fail
    vi.mocked(api.getProfile).mockImplementation(() => new Promise((_, reject) => (fail = reject)))
    await type(c, 'x', 600)
    await down(c)
    await moveTo(c, -20)
    await requestLoad(c)
    fail(new Error('server went away'))
    await settle()

    await moveTo(c, -50)
    await up()

    expect((await exported(c)).widgets.tower.x).toBe(550)
  })

  it('a load that finds no profile replaces nothing and leaves the drag live', async () => {
    const c = await mountWithProfile()
    const finish = deferredProfile()
    await type(c, 'x', 600)
    await down(c)
    await moveTo(c, -20)
    await requestLoad(c)
    finish(null)
    await settle()

    await moveTo(c, -50)
    await up()

    expect((await exported(c)).widgets.tower.x).toBe(550)
  })
})

describe('any other edit leaves a drag live (rule 41d)', () => {
  it('a typed x during a move drag is replaced by the next pointer step, placed from the drag start', async () => {
    const c = await mount()
    await type(c, 'x', 600)
    await down(c)
    await moveTo(c, -20)
    await type(c, 'x', 900) // the drag stays live
    expect(value(c, 'x')).toBe(900)
    await moveTo(c, -30)
    await up()

    expect((await exported(c)).widgets.tower.x).toBe(570)
  })
})

describe('pointercancel ends a drag exactly as pointerup does (rule 41d)', () => {
  async function cancel() {
    await fireEvent.pointerCancel(window, { clientX: 0, clientY: 0 })
    await tick()
  }

  it('keeps the last step\'s geometry and origin; later pointer movement changes nothing', async () => {
    const c = await mount()
    await edgeTowerAt130(c)
    await down(c)
    await moveTo(c, -30)
    await cancel()

    await moveTo(c, -40)
    expect(value(c, 'x')).toBe(1396) // right after the step, not only at the end
    await moveTo(c, 0)

    const tower = (await exported(c)).widgets.tower
    expect(tower.x).toBe(1396)
    expect(tower.textScaleOrigin).toEqual({ x: 1396, y: 24, w: 380, h: 900 })
  })

  it('a cancelled gesture and the next one are two edits: away, cancel, back moves the origin to 1426', async () => {
    const c = await mount()
    await edgeTowerAt130(c)
    await down(c)
    await moveTo(c, -12)
    await cancel()
    await moveTo(c, 5) // stray movement after the cancel: must not drag

    await down(c)
    await moveTo(c, 12)
    await up()

    const tower = (await exported(c)).widgets.tower
    expect(tower.x).toBe(1426)
    expect(tower.textScaleOrigin).toEqual({ x: 1426, y: 24, w: 380, h: 900 })
  })

  it('the window drag listeners live only while a drag is live, whatever ends it, and never outlive unmount', async () => {
    // Guards the how/ mechanism (config-editor.md: four listeners added per drag, removed by
    // endDrag and by unmount), not a rule 41d behaviour. A leaked window listener has no DOM
    // trace, so this counts live ones of each type. A version that only cleared `drag` at a
    // text-size change or a load would leave all four behind, so both of those end a drag here too.
    const TYPES = ['pointermove', 'pointerup', 'pointercancel', 'blur']
    const live = Object.fromEntries(TYPES.map((t) => [t, new Set()]))
    const add = window.addEventListener.bind(window)
    const remove = window.removeEventListener.bind(window)
    vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
      live[type]?.add(fn)
      return add(type, fn, opts)
    })
    vi.spyOn(window, 'removeEventListener').mockImplementation((type, fn, opts) => {
      live[type]?.delete(fn)
      return remove(type, fn, opts)
    })
    const counts = () => Object.fromEntries(TYPES.map((t) => [t, live[t].size]))
    const ALL = { pointermove: 1, pointerup: 1, pointercancel: 1, blur: 1 }
    const NONE = { pointermove: 0, pointerup: 0, pointercancel: 0, blur: 0 }

    vi.mocked(api.listProfiles).mockResolvedValue(['pit-wall'])
    vi.mocked(api.getProfile).mockResolvedValue({
      configVersion: '1',
      name: 'pit-wall',
      widgets: { tower: { visible: true, x: 100, y: 200, w: 380, h: 600 } },
    })
    const { container: c, unmount } = render(ConfigPage)
    await settle()
    expect(counts(), 'drag listeners on window before any drag').toEqual(NONE)

    await down(c)
    expect(counts(), 'drag listeners missing from window during a drag').toEqual(ALL)
    await up()
    expect(counts(), 'drag listeners left on window after pointerup').toEqual(NONE)

    await down(c)
    await cancel()
    expect(counts(), 'drag listeners left on window after pointercancel').toEqual(NONE)

    await down(c)
    expect(counts()).toEqual(ALL)
    await fireEvent(window, new Event('blur'))
    await tick()
    expect(counts(), 'drag listeners left on window after a window blur').toEqual(NONE)

    await down(c)
    expect(counts()).toEqual(ALL)
    await pick(c, 115)
    expect(counts(), 'drag listeners left on window after a text-size change').toEqual(NONE)

    await down(c)
    expect(counts()).toEqual(ALL)
    await fireEvent.change(c.querySelector('[data-testid="load"]'), { target: { value: 'pit-wall' } })
    await settle()
    expect(value(c, 'x')).toBe(100) // the load landed
    expect(counts(), 'drag listeners left on window after a profile load').toEqual(NONE)

    await down(c)
    expect(counts()).toEqual(ALL)
    unmount()
    expect(counts(), 'drag listeners leaked past unmount mid-drag').toEqual(NONE)
  })
})
