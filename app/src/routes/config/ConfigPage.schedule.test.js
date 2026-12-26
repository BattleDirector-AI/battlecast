import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'

/* `/config` exposes the Schedule section (overlay-config.md rule 80, ADR 0044): the heading, the
 * rounds and the next round. The companion server is mocked "present", so Save runs and the written
 * config is inspectable. */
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
import { FIELD_HELP } from '../../lib/configHelp.js'

beforeEach(() => {
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
  window.localStorage?.clear?.()
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

async function settle() {
  for (let i = 0; i < 8; i++) await tick()
}

const q = (container, testid) => container.querySelector(`[data-testid="${testid}"]`)

async function mountEditor({ profile = null } = {}) {
  vi.mocked(api.getProfile).mockResolvedValue(profile)
  const view = render(ConfigPage)
  await settle()
  return view.container
}

const MONZA = { date: '7 Mar', track: 'Monza' }
const SPA = { date: '14–15 Apr', track: 'Spa' }
const FUJI = { date: '', track: 'Fuji' }

function need(container, testid) {
  const el = q(container, testid)
  expect(el, `the editor has no ${testid}`).not.toBeNull()
  return el
}
async function commit(input, value, how = 'enter') {
  await fireEvent.input(input, { target: { value } })
  if (how === 'enter') await fireEvent.keyDown(input, { key: 'Enter' })
  else await fireEvent.change(input, { target: { value } })
  await settle()
}
async function click(container, testid) {
  await fireEvent.click(need(container, testid))
  await settle()
}
async function saved(container) {
  await fireEvent.click(q(container, 'save'))
  await settle()
  return vi.mocked(api.saveProfile).mock.calls.at(-1)[1].slides
}
const open = (slides) => mountEditor({ profile: { slides } })
const nextOptions = (c) => [...need(c, 'schedule-next').options].map((o) => [o.value, o.textContent.trim()])

describe('config editor: the Schedule section (rule 80)', () => {
  it('follows the Countdown section and holds its controls in order', async () => {
    const c = await open({ schedule: [MONZA] })
    const sec = need(c, 'schedule-section')
    expect(sec.closest('fieldset.widget-row')).toBeNull()
    expect(sec.querySelector('h2').textContent).toContain('Schedule')
    expect(q(c, 'countdown-section').nextElementSibling).toBe(sec)
    const ids = [...sec.querySelectorAll('input, select, textarea, button:not([data-testid^="help-"])')].map((el) => el.dataset.testid)
    expect(ids).toEqual([
      'schedule-heading',
      'schedule-date-0',
      'schedule-track-0',
      'schedule-remove-0',
      'schedule-new-date',
      'schedule-new-track',
      'schedule-add',
      'schedule-next',
    ])
    for (const el of sec.querySelectorAll('input')) {
      expect(el.getAttribute('type'), el.dataset.testid).toBe('text')
      expect(el.getAttribute('maxlength'), el.dataset.testid).toBe('80')
    }
  })

  it('shows the stored rounds, heading and next round', async () => {
    const c = await open({ schedule: [MONZA, SPA, FUJI], scheduleNext: 2, scheduleHeading: 'Season 2027' })
    expect(need(c, 'schedule-heading').value).toBe('Season 2027')
    expect(q(c, 'schedule-date-1').value).toBe('14–15 Apr')
    expect(q(c, 'schedule-track-2').value).toBe('Fuji')
    expect(q(c, 'schedule-next').value).toBe('2')
    expect(nextOptions(c)).toEqual([
      ['1', '1 · 7 Mar · Monza'],
      ['2', '2 · 14–15 Apr · Spa'],
      ['3', '3 · Fuji'],
      ['4', 'All rounds done'],
    ])
  })

  it('commits a round and the heading on Enter or on leaving, never per keystroke', async () => {
    const c = await open({ series: 'GT Cup', intro: 'x', schedule: [MONZA, SPA], scheduleNext: 2 })
    await commit(need(c, 'schedule-track-0'), '  Imola ')
    await commit(q(c, 'schedule-date-1'), '20 Apr', 'change')
    await commit(q(c, 'schedule-heading'), ' Calendar ')
    await fireEvent.input(q(c, 'schedule-date-0'), { target: { value: 'half' } })
    const slides = await saved(c)
    expect(slides.schedule).toEqual([{ date: '7 Mar', track: 'Imola' }, { date: '20 Apr', track: 'Spa' }])
    expect(slides.scheduleHeading).toBe('Calendar')
    expect(slides.scheduleNext).toBe(2)
    expect([slides.series, slides.intro]).toEqual(['GT Cup', 'x'])
  })

  it('a blank heading commits as SCHEDULE', async () => {
    const c = await open({ scheduleHeading: 'Season' })
    await commit(need(c, 'schedule-heading'), '  ')
    expect(q(c, 'schedule-heading').value).toBe('SCHEDULE')
    expect((await saved(c)).scheduleHeading).toBe('SCHEDULE')
  })
})

describe('config editor: add a round (rule 80)', () => {
  it('adds to the end by the button and by Enter, and empties the two inputs', async () => {
    const c = await open({ schedule: [MONZA] })
    await fireEvent.input(need(c, 'schedule-new-date'), { target: { value: ' 14–15 Apr ' } })
    await fireEvent.input(q(c, 'schedule-new-track'), { target: { value: 'Spa' } })
    await click(c, 'schedule-add')
    expect(q(c, 'schedule-new-date').value + q(c, 'schedule-new-track').value).toBe('')
    await commit(q(c, 'schedule-new-track'), 'Fuji')
    expect(q(c, 'schedule-new-track').value).toBe('')
    expect((await saved(c)).schedule).toEqual([MONZA, SPA, FUJI])
  })

  it('adds nothing for two blank texts', async () => {
    const c = await open({ schedule: [MONZA] })
    await fireEvent.input(need(c, 'schedule-new-date'), { target: { value: '   ' } })
    await click(c, 'schedule-add')
    expect((await saved(c)).schedule).toEqual([MONZA])
  })

  it('stops at 24 rounds', async () => {
    const c = await open({ schedule: Array.from({ length: 23 }, (_, i) => ({ date: '', track: `T${i}` })) })
    expect(need(c, 'schedule-add').disabled).toBe(false)
    await commit(q(c, 'schedule-new-track'), 'Last')
    expect(q(c, 'schedule-add').disabled).toBe(true)
    await commit(q(c, 'schedule-new-track'), 'One too many')
    const { schedule } = await saved(c)
    expect(schedule).toHaveLength(24)
    expect(schedule.at(-1).track).toBe('Last')
  })
})

describe('config editor: the next round (rule 80)', () => {
  it('writes the chosen round, and all rounds done', async () => {
    const c = await open({ schedule: [MONZA, SPA] })
    await fireEvent.change(need(c, 'schedule-next'), { target: { value: '2' } })
    expect((await saved(c)).scheduleNext).toBe(2)
    await fireEvent.change(q(c, 'schedule-next'), { target: { value: '3' } })
    expect((await saved(c)).scheduleNext).toBe(3)
  })

  it('is disabled while there are no rounds', async () => {
    const c = await open({})
    expect(need(c, 'schedule-next').disabled).toBe(true)
    await commit(q(c, 'schedule-new-track'), 'Monza')
    expect(q(c, 'schedule-next').disabled).toBe(false)
    expect(q(c, 'schedule-next').value).toBe('1')
  })

  // [name, next before, removed index, tracks left, next after]
  it.each([
    ['a round before it', 3, 0, ['Spa', 'Fuji'], 2],
    ['the next round', 2, 1, ['Monza', 'Fuji'], 2],
    ['a round after it', 1, 2, ['Monza', 'Spa'], 1],
    ['a round when all are done', 4, 1, ['Monza', 'Fuji'], 3],
    ['the last round, which is next', 3, 2, ['Monza', 'Spa'], 3],
  ])('after removing %s', async (_, before, index, tracks, after) => {
    const c = await open({ schedule: [MONZA, SPA, FUJI], scheduleNext: before })
    await click(c, `schedule-remove-${index}`)
    const slides = await saved(c)
    expect(slides.schedule.map((r) => r.track)).toEqual(tracks)
    expect(slides.scheduleNext).toBe(after)
    expect(q(c, 'schedule-next').value).toBe(String(after))
  })

  it('a commit that empties a round changes nothing, and the stored text shows again', async () => {
    const c = await open({ schedule: [FUJI, MONZA, SPA], scheduleNext: 3 })
    await commit(need(c, 'schedule-track-0'), ' ')
    expect(q(c, 'schedule-track-0').value).toBe('Fuji')
    const slides = await saved(c)
    expect(slides.schedule).toEqual([FUJI, MONZA, SPA])
    expect(slides.scheduleNext).toBe(3)
  })

  it('a click on remove after the text is cleared removes only that round', async () => {
    const c = await open({ schedule: [FUJI, MONZA, SPA] })
    // The browser sends `change` when the click takes the focus out of the input.
    await commit(need(c, 'schedule-track-0'), '', 'change')
    await click(c, 'schedule-remove-0')
    expect((await saved(c)).schedule).toEqual([MONZA, SPA])
  })

  it('a round added after all rounds are done becomes the next round', async () => {
    const c = await open({ schedule: [MONZA], scheduleNext: 2 })
    await commit(need(c, 'schedule-new-track'), 'Spa')
    expect((await saved(c)).scheduleNext).toBe(2)
    expect(q(c, 'schedule-next').selectedOptions[0].textContent).toContain('Spa')
  })
})

describe('config editor: Schedule help (rules 16, 21 and 80)', () => {
  it.each([
    ['help-schedule', 'scheduleSection', [/\/schedule\?profile=/, /preview does not show it/i, /Event section/, /no rounds/i]],
    ['help-schedule-heading', 'scheduleHeading', [/SCHEDULE/]],
    ['help-schedule-rounds', 'scheduleRounds', [/24/]],
    ['help-schedule-next', 'scheduleNext', [/done/i, /does not read the dates/i, /after each event/i]],
  ])('%s explains its control', async (testid, key, facts) => {
    const c = await open({ schedule: [MONZA] })
    const tip = need(c, testid)
    expect(need(c, 'schedule-section').contains(tip)).toBe(true)
    for (const fact of facts) expect(FIELD_HELP[key]).toMatch(fact)
  })
})
