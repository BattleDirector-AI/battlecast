import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'

/* `/config` exposes the Intro section (overlay-config.md rule 81, ADR 0045): the heading and the
 * crew. The companion server is mocked "present", so Save runs and the written config is
 * inspectable. */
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

const ANA = { role: 'Commentator', name: 'Ana Ruiz' }
const BEN = { role: 'Commentator', name: 'Ben Oduya' }
const DEE = { role: 'Director', name: 'Dee Marsh' }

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

describe('config editor: the Intro section (rule 81)', () => {
  it('follows the Schedule section and holds its controls in order', async () => {
    const c = await open({ crew: [ANA] })
    const sec = need(c, 'intro-section')
    expect(sec.closest('fieldset.widget-row')).toBeNull()
    expect(sec.querySelector('h2').textContent).toContain('Intro')
    expect(need(c, 'schedule-section').nextElementSibling).toBe(sec)
    const ids = [...sec.querySelectorAll('input, select, textarea, button:not([data-testid^="help-"])')].map((el) => el.dataset.testid)
    expect(ids).toEqual(['intro-heading', 'intro-role-0', 'intro-name-0', 'intro-remove-0', 'intro-new-role', 'intro-new-name', 'intro-add'])
    for (const el of sec.querySelectorAll('input')) {
      expect(el.getAttribute('type'), el.dataset.testid).toBe('text')
      expect(el.getAttribute('maxlength'), el.dataset.testid).toBe('80')
    }
  })

  it('shows the stored heading and people', async () => {
    const c = await open({ crew: [ANA, DEE], crewHeading: 'Your hosts' })
    expect(need(c, 'intro-heading').value).toBe('Your hosts')
    expect([q(c, 'intro-role-0').value, q(c, 'intro-name-0').value]).toEqual(['Commentator', 'Ana Ruiz'])
    expect([q(c, 'intro-role-1').value, q(c, 'intro-name-1').value]).toEqual(['Director', 'Dee Marsh'])
  })

  it('commits a person and the heading on Enter or on leaving, never per keystroke', async () => {
    const c = await open({ series: 'GT Cup', intro: 'x', crew: [ANA, BEN] })
    await commit(need(c, 'intro-name-0'), '  Ana R. ')
    await commit(q(c, 'intro-role-1'), 'Analyst', 'change')
    await commit(q(c, 'intro-heading'), ' Your hosts ')
    await fireEvent.input(q(c, 'intro-name-1'), { target: { value: 'half' } })
    const slides = await saved(c)
    expect(slides.crew).toEqual([{ role: 'Commentator', name: 'Ana R.' }, { role: 'Analyst', name: 'Ben Oduya' }])
    expect(slides.crewHeading).toBe('Your hosts')
    expect([slides.series, slides.intro]).toEqual(['GT Cup', 'x'])
  })

  it('a blank heading commits as BROADCAST TEAM, and a blank role as no role', async () => {
    const c = await open({ crew: [ANA], crewHeading: 'Your hosts' })
    await commit(need(c, 'intro-heading'), '  ')
    await commit(q(c, 'intro-role-0'), '')
    expect(q(c, 'intro-heading').value).toBe('BROADCAST TEAM')
    const slides = await saved(c)
    expect(slides.crewHeading).toBe('BROADCAST TEAM')
    expect(slides.crew).toEqual([{ role: '', name: 'Ana Ruiz' }])
  })

  it('a blank name changes nothing and the stored name shows again', async () => {
    const c = await open({ crew: [ANA, BEN] })
    await commit(need(c, 'intro-name-0'), '   ')
    expect(q(c, 'intro-name-0').value).toBe('Ana Ruiz')
    expect((await saved(c)).crew).toEqual([ANA, BEN])
  })
})

describe('config editor: add and remove a person (rule 81)', () => {
  it('adds to the end by the button and by Enter, and empties the two inputs', async () => {
    const c = await open({ crew: [ANA] })
    await fireEvent.input(need(c, 'intro-new-role'), { target: { value: ' Commentator ' } })
    await fireEvent.input(q(c, 'intro-new-name'), { target: { value: 'Ben Oduya' } })
    await click(c, 'intro-add')
    expect(q(c, 'intro-new-role').value + q(c, 'intro-new-name').value).toBe('')
    await commit(q(c, 'intro-new-name'), 'Chris Vale')
    expect((await saved(c)).crew).toEqual([ANA, BEN, { role: '', name: 'Chris Vale' }])
  })

  it('adds nothing with a blank name, and keeps the typed role', async () => {
    const c = await open({ crew: [ANA] })
    await commit(need(c, 'intro-new-role'), 'Director')
    await click(c, 'intro-add')
    expect(q(c, 'intro-new-role').value).toBe('Director')
    expect((await saved(c)).crew).toEqual([ANA])
  })

  it('stops at 12 people', async () => {
    const c = await open({ crew: Array.from({ length: 11 }, (_, i) => ({ role: '', name: `P${i}` })) })
    expect(need(c, 'intro-add').disabled).toBe(false)
    await commit(q(c, 'intro-new-name'), 'Last')
    expect(q(c, 'intro-add').disabled).toBe(true)
    await commit(q(c, 'intro-new-name'), 'One too many')
    const { crew } = await saved(c)
    expect(crew).toHaveLength(12)
    expect(crew.at(-1).name).toBe('Last')
  })

  it('a click on remove after the name is cleared removes only that person', async () => {
    const c = await open({ crew: [ANA, BEN, DEE] })
    await commit(need(c, 'intro-name-0'), '', 'change')
    await click(c, 'intro-remove-0')
    expect((await saved(c)).crew).toEqual([BEN, DEE])
  })

  it('removes its own person', async () => {
    const c = await open({ crew: [ANA, BEN, DEE] })
    await click(c, 'intro-remove-1')
    expect((await saved(c)).crew).toEqual([ANA, DEE])
    expect(q(c, 'intro-name-1').value).toBe('Dee Marsh')
  })
})

describe('config editor: Intro help (rules 16, 21 and 81)', () => {
  it.each([
    ['help-intro', 'introSection', [/\/intro\?profile=/, /preview does not show it/i, /Event section/, /no people/i]],
    ['help-intro-heading', 'introHeading', [/BROADCAST TEAM/]],
    ['help-intro-crew', 'introCrew', [/12/, /order/i]],
  ])('%s explains its control', async (testid, key, facts) => {
    const c = await open({ crew: [ANA] })
    const tip = need(c, testid)
    expect(need(c, 'intro-section').contains(tip)).toBe(true)
    for (const fact of facts) expect(FIELD_HELP[key]).toMatch(fact)
  })
})
