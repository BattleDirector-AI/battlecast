/* `/intro` is a full-screen opaque takeover slide: the broadcast crew, one row for each person with a
 * role and a name (widgets.md rules 151–155, overlay-config.md rule 73, ADR 0045). The set-up is as
 * in App.scheduleRoute.test.js: the profile is the fixture, served by a stubbed `fetch`. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick, flushSync } from 'svelte'
import App from './App.svelte'
import { FakeEventSource } from './lib/testing/fakeEventSource.js'

const CREW = [
  { role: 'Commentator', name: 'Ana Ruiz' },
  { role: 'Commentator', name: 'Ben Oduya' },
  { role: '', name: 'Chris Vale' },
  { role: 'Director', name: 'Ana Ruiz' },
]
const FULL = { series: 'GT World Cup', round: 'Round 9', track: 'Fuji', logo: '/logos/gt.png', crew: CREW }

let served
let appEl

async function settle() {
  for (let i = 0; i < 6; i++) await tick()
  flushSync()
}
async function mount(profile, { path = '/intro', query = '' } = {}) {
  served = profile
  window.history.replaceState({}, '', `${path}?profile=p${query}`)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => structuredClone(served) })),
  )
  const { container } = render(App)
  await settle()
  return container
}
async function editProfile(profile) {
  served = profile
  await vi.advanceTimersByTimeAsync(5000)
  await settle()
}

const q = (root, testid) => root.querySelector(`[data-testid="${testid}"]`)
function slide(root) {
  const el = q(root, 'intro-slide')
  expect(el, '/intro renders no intro slide').not.toBeNull()
  return el
}
/** Each row's cells as [testid, text], in document order. */
const rows = (root) =>
  [...slide(root).querySelectorAll('[data-testid="intro-person"]')].map((row) =>
    [...row.querySelectorAll('[data-testid]')].map((el) => [el.dataset.testid, el.textContent.trim()]),
  )
const row = (role, name) => [['intro-role', role], ['intro-name', name]]
const partOrder = (root) => {
  const parts = ['intro-logo', 'intro-series', 'intro-heading', 'intro-crew']
  return [...slide(root).querySelectorAll('[data-testid]')].map((el) => el.dataset.testid).filter((id) => parts.includes(id))
}

beforeEach(() => {
  appEl = document.createElement('div')
  appEl.id = 'app'
  document.body.appendChild(appEl)
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  appEl.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
  document.documentElement.style.background = ''
  document.body.style.background = ''
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.motion
})

describe('/intro route (rule 151)', () => {
  it('is full-bleed and opaque, and opens no producer connection', async () => {
    const root = await mount({ slides: FULL }, { query: '&src=http://x.test/events&class=GT3&hide=intro' })
    expect(rows(root)).toHaveLength(4)
    expect(appEl.style.maxWidth).toBe('none')
    expect(document.body.style.background).not.toBe('transparent')
    expect(document.documentElement.style.background).not.toBe('transparent')
    expect(FakeEventSource.opened).toHaveLength(0)
  })

  it('is not composed into /all', async () => {
    const root = await mount({ slides: FULL }, { path: '/all' })
    expect(q(root, 'intro-slide')).toBeNull()
  })
})

describe('/intro content (rule 152)', () => {
  it('shows the logo, the series, the heading and the crew, in that order', async () => {
    const root = await mount({ slides: { ...FULL, crewHeading: 'Your hosts' } })
    expect(partOrder(root)).toEqual(['intro-logo', 'intro-series', 'intro-heading', 'intro-crew'])
    expect(q(root, 'intro-logo').getAttribute('src')).toBe('/logos/gt.png')
    expect(q(root, 'intro-series').textContent.trim()).toBe('GT World Cup')
    expect(q(root, 'intro-heading').textContent.trim()).toBe('Your hosts')
    expect(slide(root).textContent).not.toContain('Round 9')
    expect(slide(root).textContent).not.toContain('Fuji')
  })

  it('shows one row for each person in the typed order, a repeated role included', async () => {
    const root = await mount({ slides: FULL })
    expect(rows(root)).toEqual([
      row('Commentator', 'Ana Ruiz'),
      row('Commentator', 'Ben Oduya'),
      row('', 'Chris Vale'),
      row('Director', 'Ana Ruiz'),
    ])
    expect(q(root, 'intro-heading').textContent.trim()).toBe('BROADCAST TEAM')
  })
})

describe('/intro empty fields (rule 153)', () => {
  it('with no people it shows no heading and no crew', async () => {
    const root = await mount({ slides: { ...FULL, crew: [], crewHeading: 'Your hosts' } })
    expect(partOrder(root)).toEqual(['intro-logo', 'intro-series'])
    expect(slide(root).textContent.trim()).toBe('GT World Cup')
  })

  it('with nothing typed it shows only the board', async () => {
    const root = await mount({})
    expect(slide(root).textContent.trim()).toBe('')
    expect(slide(root).querySelector('img')).toBeNull()
  })

  it('removes a logo that fails to load, and tries a new URL from a live reload', async () => {
    const root = await mount({ slides: FULL })
    slide(root)
    await fireEvent.error(q(root, 'intro-logo'))
    await settle()
    expect(q(root, 'intro-logo')).toBeNull()
    await editProfile({ slides: { ...FULL, logo: '/logos/other.png' } })
    expect(q(root, 'intro-logo')?.getAttribute('src')).toBe('/logos/other.png')
  })
})

describe('/intro live reload (rule 155) and the profile look (overlay-config rule 73)', () => {
  it('a changed crew shows at once, with no held row', async () => {
    const root = await mount({ slides: FULL })
    expect(rows(root)).toHaveLength(4)
    await editProfile({ slides: { ...FULL, crew: [{ role: 'Host', name: 'Dee Marsh' }] } })
    expect(rows(root)).toEqual([row('Host', 'Dee Marsh')])
  })

  it('writes data-theme and data-motion from the profile, and again on a live reload', async () => {
    const root = await mount({ slides: FULL, theme: { preset: 'vintage70' }, reducedMotion: true })
    slide(root)
    expect(document.documentElement.dataset.theme).toBe('vintage70')
    expect(document.documentElement.dataset.motion).toBe('reduced')
    await editProfile({ slides: FULL, theme: { preset: 'vintage80' }, reducedMotion: false })
    expect(document.documentElement.dataset.theme).toBe('vintage80')
    expect(document.documentElement.dataset.motion).toBe('full')
  })
})
