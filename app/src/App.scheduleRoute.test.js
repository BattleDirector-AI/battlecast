/* `/schedule` is a full-screen opaque takeover slide: the season's rounds, with the done rounds and
 * the next round marked (widgets.md rules 142–147, overlay-config.md rule 73, ADR 0044).
 *
 * As App.countdownRoute.test.js: a stubbed `fetch` plays the companion server and serves `served`.
 * The profile is the fixture, because the slide reads no producer state. FakeEventSource proves the
 * page opens no producer connection. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick, flushSync } from 'svelte'
import App from './App.svelte'
import { FakeEventSource } from './lib/testing/fakeEventSource.js'

const SCHEDULE = [
  { date: '7 Mar', track: 'Monza' },
  { date: '14–15 Apr', track: 'Spa-Francorchamps' },
  { date: 'TBA', track: 'Le Mans' },
]
const FULL = {
  series: 'GT World Cup',
  round: 'Round 9',
  track: 'Fuji',
  logo: '/logos/gt.png',
  schedule: SCHEDULE,
  scheduleNext: 2,
}
const rounds = (n) => Array.from({ length: n }, (_, i) => ({ date: `Day ${i + 1}`, track: `Track ${i + 1}` }))

let served
let appEl

async function settle() {
  for (let i = 0; i < 6; i++) await tick()
  flushSync()
}
async function mount(profile, { path = '/schedule', query = '' } = {}) {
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
const cell = (row, name) => row.querySelector(`[data-testid="schedule-${name}"]`)?.textContent.trim()
function slide(root) {
  const el = q(root, 'schedule-slide')
  expect(el, '/schedule renders no schedule slide').not.toBeNull()
  return el
}
/** Each row as [number, date, track, marker, state]. */
const table = (root) =>
  [...slide(root).querySelectorAll('[data-testid="schedule-round"]')].map((row) => [
    cell(row, 'number'),
    cell(row, 'date'),
    cell(row, 'track'),
    cell(row, 'marker'),
    row.dataset.state,
  ])
const partOrder = (root) => {
  const parts = ['schedule-logo', 'schedule-series', 'schedule-heading', 'schedule-list']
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

describe('/schedule route (rule 142)', () => {
  it('is full-bleed and opaque, and opens no producer connection', async () => {
    const root = await mount({ slides: FULL }, { query: '&src=http://x.test/events&class=GT3&hide=schedule' })
    expect(table(root)).toHaveLength(3)
    expect(appEl.style.maxWidth).toBe('none')
    expect(document.body.style.background).not.toBe('transparent')
    expect(document.documentElement.style.background).not.toBe('transparent')
    expect(FakeEventSource.opened).toHaveLength(0)
  })

  it('is not composed into /all', async () => {
    const root = await mount({ slides: FULL }, { path: '/all' })
    expect(q(root, 'schedule-slide')).toBeNull()
  })
})

describe('/schedule content (rules 143 and 144)', () => {
  it('shows the logo, the series, the heading and the list, in that order', async () => {
    const root = await mount({ slides: { ...FULL, scheduleHeading: 'Season 2027' } })
    expect(partOrder(root)).toEqual(['schedule-logo', 'schedule-series', 'schedule-heading', 'schedule-list'])
    expect(q(root, 'schedule-logo').getAttribute('src')).toBe('/logos/gt.png')
    expect(q(root, 'schedule-series').textContent.trim()).toBe('GT World Cup')
    expect(q(root, 'schedule-heading').textContent.trim()).toBe('Season 2027')
    expect(slide(root).textContent).not.toContain('Round 9')
    expect(slide(root).textContent).not.toContain('Fuji')
  })

  it('shows each round with its number, date, track and marker', async () => {
    const root = await mount({ slides: FULL })
    slide(root)
    expect(q(root, 'schedule-heading').textContent.trim()).toBe('SCHEDULE')
    expect(table(root)).toEqual([
      ['1', '7 Mar', 'Monza', 'DONE', 'done'],
      ['2', '14–15 Apr', 'Spa-Francorchamps', 'NEXT', 'next'],
      ['3', 'TBA', 'Le Mans', '', 'upcoming'],
    ])
  })

  it('shows every round as done when the next round is after the last', async () => {
    const root = await mount({ slides: { ...FULL, scheduleNext: 4 } })
    expect(table(root).map((r) => r.slice(3))).toEqual([['DONE', 'done'], ['DONE', 'done'], ['DONE', 'done']])
  })

  it('does not read the clock: a real date in the past stays next', async () => {
    vi.setSystemTime(new Date(2030, 0, 1))
    const root = await mount({ slides: { schedule: [{ date: '2026-03-07', track: 'Monza' }], scheduleNext: 1 } })
    expect(table(root)).toEqual([['1', '2026-03-07', 'Monza', 'NEXT', 'next']])
  })
})

describe('/schedule empty fields (rule 145)', () => {
  it('with no rounds it shows no heading and no list', async () => {
    const root = await mount({ slides: { ...FULL, schedule: [], scheduleHeading: 'Season' } })
    expect(partOrder(root)).toEqual(['schedule-logo', 'schedule-series'])
    expect(slide(root).textContent.trim()).toBe('GT World Cup')
  })

  it('with nothing typed it shows only the board', async () => {
    const root = await mount({})
    expect(slide(root).textContent.trim()).toBe('')
    expect(slide(root).querySelector('img')).toBeNull()
  })

  it('a round with an empty part keeps its row and all four cells', async () => {
    const root = await mount({ slides: { schedule: [{ track: 'Monza' }, { date: '1 May' }] } })
    expect(partOrder(root)).toEqual(['schedule-heading', 'schedule-list'])
    expect(table(root)).toEqual([
      ['1', '', 'Monza', 'NEXT', 'next'],
      ['2', '1 May', '', '', 'upcoming'],
    ])
  })

  it('removes a logo that fails to load, and tries a new URL from a live reload', async () => {
    const root = await mount({ slides: FULL })
    slide(root)
    await fireEvent.error(q(root, 'schedule-logo'))
    await settle()
    expect(q(root, 'schedule-logo')).toBeNull()
    await editProfile({ slides: { ...FULL, logo: '/logos/other.png' } })
    expect(q(root, 'schedule-logo')?.getAttribute('src')).toBe('/logos/other.png')
  })
})

describe('/schedule columns (rule 146)', () => {
  it.each([
    [3, '1', '3'],
    [12, '1', '12'],
    [13, '2', '12'],
    [24, '2', '12'],
  ])('%i rounds: %s column(s) of at most %s rows, in order', async (n, columns, rows) => {
    const root = await mount({ slides: { schedule: rounds(n) } })
    expect(table(root).map((r) => r[2])).toEqual(rounds(n).map((r) => r.track))
    const list = q(root, 'schedule-list')
    expect(list.dataset.columns).toBe(columns)
    expect(list.style.getPropertyValue('--schedule-rows').trim()).toBe(rows)
  })
})

describe('/schedule live reload (rule 147) and the profile look (overlay-config rule 73)', () => {
  it('a new next round shows at once under full motion, with no second row', async () => {
    const root = await mount({ slides: FULL })
    expect(table(root).map((r) => r[4])).toEqual(['done', 'next', 'upcoming'])
    await editProfile({ slides: { ...FULL, scheduleNext: 3 } })
    expect(table(root).map((r) => r[4])).toEqual(['done', 'done', 'next'])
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
