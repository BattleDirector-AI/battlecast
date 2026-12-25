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
