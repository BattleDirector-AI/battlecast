import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'

/* `/config` text size (overlay-config.md rules 40-41, ADR 0043; was ADR 0015's preset select):
 * a slider from 100 to 200 in steps of 5 on every text-rendering widget, with a `%` readout and
 * help copy. Each value applies at once on `input`, as the plate-opacity slider does, and
 * resizes the widget from its 100 geometry. The companion server is mocked "present" so Save
 * runs and the written config is inspectable. */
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
import { DEFAULT_CONFIG } from '../../lib/overlayConfig.js'
import { FIELD_HELP } from '../../lib/configHelp.js'

// Rule 40's list: every widget but logos.
const TEXT_WIDGETS = [
  'tower',
  'battle',
  'driver',
  'qualifying',
  'racecontrol',
  'onboard',
  'updates',
  'info',
  'weather',
  'replay',
]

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

const slider = (container, key) => container.querySelector(`[data-testid="text-scale-${key}"]`)
const readout = (container, key) => container.querySelector(`[data-testid="text-scale-value-${key}"]`)
/** The readout text, failing with a clear message when there is no readout. */
function shown(container, key) {
  const el = readout(container, key)
  expect(el, `no text-size readout for ${key}`).toBeTruthy()
  return el.textContent.trim()
}

/** Move the slider to `value`: one `input` event, as a drag of the thumb fires (rule 44a). */
async function slide(container, key, value) {
  const el = slider(container, key)
  expect(el, `no text-size control for ${key}`).toBeTruthy()
  await fireEvent.input(el, { target: { value: String(value) } })
  await tick()
}

const num = (container, field, key = 'tower') =>
  Number(container.querySelector(`[data-testid="${field}-${key}"]`).value)

describe('config editor: per-widget text size slider', () => {
  it('gives every text-rendering widget a 100-200 range slider in steps of 5, at 100', async () => {
    const { container } = render(ConfigPage)
    await settle()

    for (const key of TEXT_WIDGETS) {
      const el = slider(container, key)
      expect(el, `no text-size control for ${key}`).toBeTruthy()
      expect(el.tagName, key).toBe('INPUT')
      expect(el.type, key).toBe('range')
      expect(el.getAttribute('min'), key).toBe('100')
      expect(el.getAttribute('max'), key).toBe('200')
      expect(el.getAttribute('step'), key).toBe('5')
      expect(el.value, key).toBe('100')
    }
  })

  it('shows each widget\'s value as a percent next to the slider', async () => {
    const { container } = render(ConfigPage)
    await settle()
    for (const key of TEXT_WIDGETS) {
      expect(shown(container, key), key).toBe('100%')
    }
  })

  it('gives logos, which renders no text, no slider and no readout', async () => {
    const { container } = render(ConfigPage)
    await settle()
    expect(slider(container, 'logos')).toBeNull()
    expect(readout(container, 'logos')).toBeNull()
  })

  it('the readout follows the slider on input', async () => {
    const { container } = render(ConfigPage)
    await settle()
    await slide(container, 'tower', 130)
    expect(shown(container, 'tower')).toBe('130%')
    await slide(container, 'tower', 175)
    expect(shown(container, 'tower')).toBe('175%')
    expect(shown(container, 'battle')).toBe('100%')
  })

  it('resizes the tower on each input: 400 -> 460 at 115 -> 520 at 130 -> 400 at 100, x/y/h untouched', async () => {
    const { container } = render(ConfigPage)
    await settle()
    const d = DEFAULT_CONFIG.widgets.tower
    expect(num(container, 'w')).toBe(400)

    await slide(container, 'tower', 115)
    expect(num(container, 'w')).toBe(460)
    // The live preview slot follows the edited geometry.
    expect(container.querySelector('[data-testid="widget-tower"]').style.width).toBe('460px')

    await slide(container, 'tower', 130)
    expect(num(container, 'w')).toBe(520)

    await slide(container, 'tower', 100)
    expect(num(container, 'w')).toBe(400)

    for (const f of ['x', 'y', 'h']) expect(num(container, f), f).toBe(d[f])
  })

  it('at 200 the default tower grows taller too and is kept on canvas: 800 × 1080 at y 0', async () => {
    const { container } = render(ConfigPage)
    await settle()
    await slide(container, 'tower', 200)
    expect(num(container, 'w')).toBe(800)
    expect(num(container, 'h')).toBe(1080)
    expect(num(container, 'y')).toBe(0)
    const style = container.querySelector('[data-testid="widget-tower"]').style
    expect(style.height).toBe('1080px')

    await slide(container, 'tower', 100)
    expect([num(container, 'x'), num(container, 'y'), num(container, 'w'), num(container, 'h')]).toEqual([
      24, 24, 400, 900,
    ])
  })

  it('resizes only the widget whose slider moved', async () => {
    const { container } = render(ConfigPage)
    await settle()
    const battleW = num(container, 'w', 'battle')
    const battleH = num(container, 'h', 'battle')
    await slide(container, 'tower', 200)
    expect(num(container, 'w'), 'the tower slider did not apply').toBe(800)
    expect(num(container, 'w', 'battle')).toBe(battleW)
    expect(num(container, 'h', 'battle')).toBe(battleH)
  })

  it('round-trips the number and the widened width into the saved profile', async () => {
    const { container } = render(ConfigPage)
    await settle()
    await slide(container, 'tower', 130)
    await fireEvent.click(container.querySelector('[data-testid="save"]'))
    await tick()

    expect(api.saveProfile).toHaveBeenCalledTimes(1)
    const saved = vi.mocked(api.saveProfile).mock.calls[0][1]
    expect(saved.widgets.tower.textScale).toBe(130)
    expect(saved.widgets.tower.w).toBe(520)
    expect(saved.widgets.tower.textScaleOrigin).toEqual({ x: 24, y: 24, w: 400, h: 900 })
    expect(saved.widgets.battle.textScale).toBe(100)
  })

  it('a loaded older profile at larger shows the slider at 130 and the readout 130%', async () => {
    vi.mocked(api.listProfiles).mockResolvedValue(['old'])
    vi.mocked(api.getProfile).mockResolvedValue({
      configVersion: '1',
      name: 'old',
      widgets: { tower: { visible: true, x: 24, y: 24, w: 520, h: 900, textScale: 'larger' } },
    })
    const { container } = render(ConfigPage)
    await settle()
    await fireEvent.change(container.querySelector('[data-testid="load"]'), { target: { value: 'old' } })
    await settle()
    expect(num(container, 'w')).toBe(520) // the load landed
    expect(slider(container, 'tower').value).toBe('130')
    expect(shown(container, 'tower')).toBe('130%')
  })

  it('explains the control in the UI on every widget that offers it', async () => {
    const { container } = render(ConfigPage)
    await settle()

    for (const key of TEXT_WIDGETS) {
      const btn = container.querySelector(`[data-testid="help-text-scale-${key}"]`)
      expect(btn, `no text-size help for ${key}`).toBeTruthy()
      await fireEvent.click(btn)
      await tick()
      const pop = container.querySelector(`[data-testid="help-text-scale-${key}-text"]`)
      expect(pop, `text-size help for ${key} did not open`).toBeTruthy()
      expect(pop.textContent.trim()).toBe(FIELD_HELP.textScale)
      await fireEvent.keyDown(document, { key: 'Escape' })
      await tick()
    }
  })

  it('the help copy states the range, the wider and taller widget, and the move to stay on the canvas', () => {
    const copy = FIELD_HELP.textScale
    // The range the slider covers (rule 40).
    expect(copy).toMatch(/100\s*%/)
    expect(copy).toMatch(/200\s*%/)
    // Rule 40: the copy tells the broadcaster what rule 41 does to the geometry: wider, taller
    // above 130%, and moved to stay on the canvas.
    expect(copy.toLowerCase(), 'no mention of the width change').toMatch(/wid/)
    expect(copy.toLowerCase(), 'no mention of the height change above 130%').toMatch(/tall|height/)
    expect(copy.toLowerCase(), 'no mention of the widget moving to stay on the canvas').toMatch(/canvas|move/)
  })
})
