/* The Schedule keys of the profile's `slides` section (overlay-config.md rule 73, steps 7 to 9;
 * ADR 0044). Each case feeds `normalizeConfig` a raw profile and reads the normalized section. */
import { describe, it, expect } from 'vitest'
import { normalizeConfig, DEFAULT_CONFIG } from './overlayConfig.js'

const sl = (slides) => normalizeConfig({ slides }).slides
const rounds = (n) => Array.from({ length: n }, (_, i) => ({ date: `Day ${i + 1}`, track: `Track ${i + 1}` }))

describe('schedule defaults (rule 73)', () => {
  it('no rounds, round 1 next, and the SCHEDULE heading', () => {
    for (const out of [DEFAULT_CONFIG.slides, sl(undefined), sl(null), sl([]), sl({ series: 'GT Cup' })]) {
      expect(out.schedule).toEqual([])
      expect(out.scheduleNext).toBe(1)
      expect(out.scheduleHeading).toBe('SCHEDULE')
    }
  })
})

describe('slides.schedule (rule 73, step 7)', () => {
  it('keeps each round as its date and track text, trimmed and cut to 80 characters', () => {
    const out = sl({ schedule: [{ date: '  14–15 Nov ', track: ' Monza ', laps: 20 }, { date: 'TBA', track: 'x'.repeat(90) }] })
    expect(out.schedule).toEqual([
      { date: '14–15 Nov', track: 'Monza' },
      { date: 'TBA', track: 'x'.repeat(80) },
    ])
  })

  it('a missing or non-string part is empty, and the round stays', () => {
    expect(sl({ schedule: [{ date: 5, track: 'Spa' }, { date: '1 May' }] }).schedule).toEqual([
      { date: '', track: 'Spa' },
      { date: '1 May', track: '' },
    ])
  })

  it('drops an entry that is not an object, and a round with no text', () => {
    const out = sl({ schedule: [null, 'Spa', 7, ['1 May', 'Spa'], {}, { date: ' ', track: '' }, { track: 'Spa' }] })
    expect(out.schedule).toEqual([{ date: '', track: 'Spa' }])
  })

  it('keeps the first 24 rounds, counted after the drop', () => {
    const out = sl({ schedule: [null, ...rounds(26)] })
    expect(out.schedule).toEqual(rounds(24))
  })

  it('a value that is not an array gives no rounds', () => {
    for (const bad of [null, 'Spa', 3, { 0: { track: 'Spa' }, length: 1 }]) {
      expect(sl({ schedule: bad }).schedule, JSON.stringify(bad)).toEqual([])
    }
  })
})

describe('slides.scheduleNext (rule 73, step 8)', () => {
  const next = (scheduleNext, n = 3) => sl({ schedule: rounds(n), scheduleNext }).scheduleNext

  it('keeps a whole number from 1 to one more than the number of rounds', () => {
    for (const n of [1, 2, 3, 4]) expect(next(n)).toBe(n)
    expect(next('2'), 'a numeric string is a valid number (rule 6)').toBe(2)
  })

  it('a greater whole number gives all rounds done', () => {
    expect(next(5)).toBe(4)
    expect(next(99)).toBe(4)
    expect(next(4, 0), 'no rounds').toBe(1)
  })

  it('counts the rounds that are kept, not the raw entries', () => {
    expect(sl({ schedule: [null, {}, ...rounds(2)], scheduleNext: 5 }).scheduleNext).toBe(3)
  })

  it('every other value gives round 1', () => {
    for (const bad of [0, -1, 2.5, 7.5, NaN, null, true, '', 'two', [2], {}]) expect(next(bad), String(bad)).toBe(1)
  })
})

describe('slides.scheduleHeading (rule 73, step 9)', () => {
  it('is text, and a blank or non-string value gives the default', () => {
    expect(sl({ scheduleHeading: '  Calendario 2027 ' }).scheduleHeading).toBe('Calendario 2027')
    expect(sl({ scheduleHeading: 'x'.repeat(90) }).scheduleHeading).toBe('x'.repeat(80))
    for (const bad of ['', '   ', null, 5]) expect(sl({ scheduleHeading: bad }).scheduleHeading).toBe('SCHEDULE')
  })
})
