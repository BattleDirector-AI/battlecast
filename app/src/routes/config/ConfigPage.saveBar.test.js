import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/* `/config` keeps Save and the unsaved-changes marker in view (overlay-config.md rule 76). They
 * were at the top of a panel several thousand pixels long, so a change far down it looked applied.
 *
 * happy-dom does no layout and Vitest does not load component CSS, so `declared` reads the
 * component's own style block and applies the rules whose selector matches the element. */
vi.mock('../../lib/configApi.js', () => ({
  serverAvailable: vi.fn(async () => true),
  listProfiles: vi.fn(async () => []),
  listLogos: vi.fn(async () => []),
  getProfile: vi.fn(async () => null),
  saveProfile: vi.fn(async () => ({ saved: true })),
  uploadLogo: vi.fn(),
  deleteLogo: vi.fn(async () => true),
  deleteProfile: vi.fn(async () => true),
}))

import ConfigPage from './ConfigPage.svelte'
import { FakeEventSource } from '../../lib/testing/fakeEventSource.js'
import * as api from '../../lib/configApi.js'

const NOTE = 'OBS does not show these changes yet.'
const CSS = /<style[^>]*>([\s\S]*?)<\/style>/
  .exec(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'ConfigPage.svelte'), 'utf8'),
  )[1]
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** Specificity of a class/attribute/type selector (the component uses no ids) as one number. */
const specificity = (sel) =>
  (sel.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) ?? []).length * 100 +
  (sel.match(/(?:^|[\s>+~])[a-z][\w-]*/gi) ?? []).length

/** The value the component's CSS (or an inline style) gives `prop` on `el`: the most specific
 *  matching rule, then the last one in the source. */
function declared(el, prop) {
  let value = ''
  let best = -1
  for (const [, selectors, body] of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.includes(':global')) continue
    const matching = selectors.split(',').map((s) => s.trim()).filter((s) => el.matches(s))
    if (!matching.length) continue
    const rank = Math.max(...matching.map(specificity))
    for (const decl of body.split(';')) {
      const at = decl.indexOf(':')
      if (decl.slice(0, at).trim() !== prop || rank < best) continue
      value = decl.slice(at + 1).trim()
      best = rank
    }
  }
  return el.style.getPropertyValue(prop) || value
}

beforeEach(() => {
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
  window.localStorage.clear()
  window.history.replaceState({}, '', '/config?profile=race')
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/config')
})

async function settle() {
  for (let i = 0; i < 8; i++) await tick()
  await new Promise((r) => setTimeout(r, 0))
  for (let i = 0; i < 4; i++) await tick()
}
const $ = (c, id) => c.querySelector(`[data-testid="${id}"]`)
async function open() {
  const { container } = render(ConfigPage)
  await settle()
  const bar = $(container, 'save-bar')
  expect(bar, 'the editor has no save bar').toBeTruthy()
  return { container, bar }
}
async function setNameStyle(c, value) {
  const el = $(c, 'name-style')
  el.value = value
  await fireEvent.change(el)
  await settle()
}

describe('config editor: Save stays in view (rule 76)', () => {
  it('has the only Save, the marker, the profile name and the status line in the bar', async () => {
    const { container, bar } = await open()

    expect(container.querySelectorAll('[data-testid="save"]')).toHaveLength(1)
    expect($(bar, 'save')?.textContent.trim()).toBe('Save')
    expect($(bar, 'save-state')?.textContent.trim()).toBe('No unsaved changes')
    expect($(bar, 'save-bar-profile')?.textContent.trim()).toBe('race')
    expect($(bar, 'status')).toBeTruthy()
  })

  it('keeps the bar at the top of the window for the whole page', async () => {
    const { container, bar } = await open()

    expect(declared(bar, 'position')).toBe('sticky')
    expect(parseFloat(declared(bar, 'top'))).toBe(0)
    // Sticky holds only inside the parent, so the parent must hold the first and last controls.
    for (const id of ['profile-name', 'name-style', 'obs-url']) {
      expect(bar.parentElement.contains($(container, id)), `${id} is outside the bar's parent`).toBe(true)
      expect(bar.contains($(container, id)), `${id} is in the bar`).toBe(false)
    }
    // The help popover (HelpTip.svelte) is at 20 in the same stacking context.
    expect(Number(declared(bar, 'z-index')), 'a help popover covers the bar').toBeGreaterThan(20)
  })

  it('gives the bar one height and keeps the sticky preview below it', async () => {
    const { container, bar } = await open()
    const preview = $(container, 'preview-stage').parentElement

    expect(parseFloat(declared(bar.parentElement, '--save-bar-h'))).toBeGreaterThan(0)
    expect(declared(bar, 'height')).toBe('var(--save-bar-h)')
    expect(declared(preview, 'position')).toBe('sticky')
    expect(declared(preview, 'top')).toBe('calc(var(--save-bar-h) + 1rem)')
    expect(declared($(bar, 'save').closest('.row'), 'flex-wrap')).toBe('nowrap')
  })

  it('shows the OBS note only while changes are unsaved', async () => {
    const { container, bar } = await open()
    expect(bar.textContent).not.toContain(NOTE)

    await setNameStyle(container, 'full')
    expect($(bar, 'save-state').textContent.trim()).toBe('Unsaved changes')
    expect($(bar, 'unsaved-note')?.textContent.trim()).toBe(NOTE)

    await fireEvent.click($(bar, 'save'))
    await settle()
    expect(api.saveProfile.mock.calls[0][0]).toBe('race')
    expect(api.saveProfile.mock.calls[0][1].theme.nameStyle).toBe('full')
    expect($(bar, 'save-state').textContent.trim()).toBe('No unsaved changes')
    expect(bar.textContent).not.toContain(NOTE)
  })

  it('keeps the OBS note when the save fails', async () => {
    const { container, bar } = await open()
    await setNameStyle(container, 'full')
    api.saveProfile.mockRejectedValueOnce(new Error('disk full'))

    await fireEvent.click($(bar, 'save'))
    await settle()

    expect($(bar, 'status').textContent).toContain('disk full')
    expect($(bar, 'unsaved-note')?.textContent.trim()).toBe(NOTE)
  })

  it('shows the profile name as the broadcaster types it', async () => {
    const { container, bar } = await open()
    const field = $(container, 'profile-name')
    field.value = 'sunday'
    await fireEvent.input(field)
    await settle()

    expect($(bar, 'save-bar-profile')?.textContent.trim()).toBe('sunday')
    expect($(bar, 'unsaved-note')?.textContent.trim()).toBe(NOTE)
  })

  it('gives the page heading the bar colour, not the global near-black heading colour', async () => {
    const { bar } = await open()
    const h1 = bar.querySelector('h1')

    expect(h1.textContent.trim()).toBe('battlecast overlay config')
    expect(declared(h1, 'color')).toBe('inherit')
  })

  it('lets the preview column shrink so the page fits a narrow window', async () => {
    const { container } = await open()
    const body = container.querySelector('.config__body')

    expect(declared(body, 'grid-template-columns')).toBe('minmax(0, 1fr) 380px')
  })
})

/* Rules 78 and 79: a cut status text opens in a floating box, and an empty profile name shows a
 * placeholder and disables Save. happy-dom does no layout, so `scrollWidth` and `clientWidth` are
 * 0: `cutStatus` stubs them on the status line element itself, after the status text is set, to make
 * its text cut or not cut. So the build must measure at event time and on the `status` element.
 * The box must not sit inside an ancestor that clips: a box inside `.config__status`
 * (`overflow: hidden`) fails, a box whose containing block is the sticky bar passes. */
const LONG = 'a very long reason the disk refused the write and the save bar cannot show it all'
const FULL = `Save failed: ${LONG}`
const HINT = 'Type a profile name to save.'
const box = () => document.querySelector('[data-testid="status-full"]')

function cutStatus(bar, cut) {
  const status = $(bar, 'status')
  Object.defineProperty(status, 'scrollWidth', { configurable: true, value: cut ? 600 : 100 })
  Object.defineProperty(status, 'clientWidth', { configurable: true, value: 100 })
  return status
}
async function failLongSave(container, bar) {
  await setNameStyle(container, 'full')
  api.saveProfile.mockRejectedValueOnce(new Error(LONG))
  await fireEvent.click($(bar, 'save'))
  await settle()
  expect($(bar, 'status').textContent).toBe(FULL)
}
async function hover(el) {
  for (const type of ['pointerOver', 'pointerEnter', 'mouseOver', 'mouseEnter']) await fireEvent[type](el)
  await settle()
}
async function unhover(el) {
  for (const type of ['pointerOut', 'pointerLeave', 'mouseOut', 'mouseLeave']) await fireEvent[type](el)
  await settle()
}
/** A real tap, in the order a phone sends it: the touch pointer enters, presses, moves the focus
 *  to the element, lifts and leaves, then the browser sends the mouse-compat events and the click. */
async function tap(el) {
  const touch = { pointerType: 'touch' }
  await fireEvent.pointerOver(el, touch)
  await fireEvent.pointerEnter(el, touch)
  await fireEvent.pointerDown(el, touch)
  el.focus()
  await fireEvent.pointerUp(el, touch)
  await fireEvent.pointerOut(el, touch)
  await fireEvent.pointerLeave(el, touch)
  await fireEvent.mouseOver(el)
  await fireEvent.click(el)
  await settle()
}
async function typeName(c, value) {
  const field = $(c, 'profile-name')
  field.value = value
  await fireEvent.input(field)
  await settle()
}

describe('config editor: a cut status text opens in full (rule 78)', () => {
  it('shows the full text in a box while the pointer is over the status line', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)
    expect(box(), 'the box shows before any hover').toBeNull()

    await hover(status)
    expect(box()?.textContent.trim()).toBe(FULL)

    await unhover(status)
    expect(box(), 'the box stays after the pointer leaves').toBeNull()
  })

  it('shows the box while the status line has keyboard focus, and Escape closes it', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)
    expect(status.getAttribute('tabindex'), 'the keyboard cannot reach the status line').toBe('0')

    status.focus()
    await settle()
    expect(box()?.textContent.trim()).toBe(FULL)

    await fireEvent.keyDown(status, { key: 'Escape' })
    await settle()
    expect(box(), 'Escape leaves the box open').toBeNull()

    status.blur()
    status.focus()
    await settle()
    expect(box()?.textContent.trim()).toBe(FULL)
    status.blur()
    await settle()
    expect(box(), 'the box stays after the focus leaves').toBeNull()
  })

  it('opens on a tap and closes on a second tap', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)

    await tap(status)
    expect(box()?.textContent.trim()).toBe(FULL)

    await tap(status)
    expect(box(), 'a second tap leaves the box open').toBeNull()

    await tap(status)
    expect(box()?.textContent.trim(), 'a third tap does not open the box').toBe(FULL)
  })

  it('stays open when a mouse click lands on the status line under the pointer', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)

    await hover(status)
    await fireEvent.mouseDown(status)
    await fireEvent.mouseUp(status)
    await fireEvent.click(status)
    await settle()
    expect(box()?.textContent.trim(), 'a mouse click closes the box').toBe(FULL)
  })

  it('closes on a tap outside the status line and stays closed after Escape until re-entry', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)

    await tap(status)
    expect(box()?.textContent.trim()).toBe(FULL)
    // Only pointer events and a click: a browser does not move the focus to an <h1>.
    const outside = container.querySelector('h1')
    await fireEvent.pointerDown(outside, { pointerType: 'touch' })
    await fireEvent.pointerUp(outside, { pointerType: 'touch' })
    await fireEvent.click(outside)
    await settle()
    expect(box(), 'a tap outside leaves the box open').toBeNull()

    await hover(status)
    expect(box()?.textContent.trim()).toBe(FULL)
    await fireEvent.keyDown(status, { key: 'Escape' })
    await settle()
    expect(box(), 'Escape leaves the box open').toBeNull()
    await unhover(status)
    await hover(status)
    expect(box()?.textContent.trim()).toBe(FULL)
  })

  it('opens on keyboard focus after a touch press on another control', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)

    // The press is on Save, not on the status line, so no status click clears the touch flag.
    await tap($(bar, 'save'))
    cutStatus(bar, true)
    await fireEvent.keyDown($(bar, 'save'), { key: 'Tab', shiftKey: true })
    status.focus()
    await settle()
    expect(box()?.textContent.trim(), 'a key press after a touch does not open the box').toBe(
      $(bar, 'status').textContent.trim(),
    )
  })

  it('closes when a new status text that fits replaces the cut one', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, true)
    await hover(status)
    expect(box()?.textContent.trim()).toBe(FULL)

    // The pointer stays on the status line; only the text changes.
    cutStatus(bar, false)
    await fireEvent.click($(bar, 'save'))
    await settle()
    expect($(bar, 'status').textContent).toBe('Saved profile "race".')
    expect(box(), 'the box stays open for a text that fits').toBeNull()
  })

  it('floats over the page: the bar keeps its height and no ancestor clips the box', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const heightBefore = declared(bar, 'height')
    await hover(cutStatus(bar, true))

    const floating = box()
    expect(floating, 'no box to measure').toBeTruthy()
    expect(['absolute', 'fixed']).toContain(declared(floating, 'position'))
    expect(declared(bar, 'height')).toBe(heightBefore)
    expect(heightBefore).toBe('var(--save-bar-h)')
    expect(bar.style.height + bar.style.minHeight, 'the bar gets an inline height').toBe('')
    for (let el = floating.parentElement; el && el !== document.body; el = el.parentElement) {
      expect(['hidden', 'clip', 'auto', 'scroll'], `${el.className} clips the box`).not.toContain(
        declared(el, 'overflow'),
      )
    }
  })

  it('does not show the box when the status line does not cut its text', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    const status = cutStatus(bar, false)

    await hover(status)
    status.focus()
    await tap(status)
    expect(box()).toBeNull()
  })
})

describe('config editor: an empty profile name (rule 79)', () => {
  it('shows a muted (no name) in place of the name', async () => {
    const { container, bar } = await open()
    const named = declared($(bar, 'save-bar-profile'), 'color')
    await typeName(container, '')

    const shown = $(bar, 'save-bar-profile')
    expect(shown.textContent.trim()).toBe('(no name)')
    expect(declared(shown, 'color'), 'the placeholder has the colour of a name').not.toBe(named)
    expect(declared(shown, 'color')).not.toBe('')
  })

  it('disables Save and shows the hint while the name is empty', async () => {
    const { container, bar } = await open()
    expect($(bar, 'name-hint')).toBeNull()
    expect($(bar, 'save').disabled).toBe(false)

    await typeName(container, '')
    expect($(bar, 'save').disabled, 'Save is enabled with no name').toBe(true)
    expect($(bar, 'name-hint')?.textContent.trim()).toBe(HINT)

    const hint = $(bar, 'name-hint')
    expect(
      $(bar, 'save').closest('.row').contains(hint) || declared(hint, 'position') === 'absolute',
      'the hint can wrap the bar to a second row',
    ).toBe(true)
    expect(bar.style.height + bar.style.minHeight).toBe('')

    await fireEvent.click($(bar, 'save'))
    await settle()
    expect(api.saveProfile).not.toHaveBeenCalled()
  })

  it('counts a name of only spaces as empty', async () => {
    const { container, bar } = await open()
    await typeName(container, '   ')

    expect($(bar, 'save-bar-profile').textContent.trim()).toBe('(no name)')
    expect($(bar, 'save').disabled).toBe(true)
    expect($(bar, 'name-hint')?.textContent.trim()).toBe(HINT)
  })

  it('enables Save and removes the placeholder and the hint once a name is typed', async () => {
    const { container, bar } = await open()
    await typeName(container, '')
    expect($(bar, 'save').disabled).toBe(true)

    await typeName(container, 'sunday')
    expect($(bar, 'save').disabled).toBe(false)
    expect($(bar, 'save-bar-profile').textContent.trim()).toBe('sunday')
    expect($(bar, 'name-hint')).toBeNull()

    await fireEvent.click($(bar, 'save'))
    await settle()
    expect(api.saveProfile.mock.calls[0][0]).toBe('sunday')
  })
})

describe('config editor: the status line shows its text once (rule 78)', () => {
  it('has no native title tooltip, so the full text does not show twice', async () => {
    const { container, bar } = await open()
    await failLongSave(container, bar)
    expect($(bar, 'status').hasAttribute('title')).toBe(false)
  })
})
