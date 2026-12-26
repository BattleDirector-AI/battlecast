import { describe, it, expect, afterEach, vi } from 'vitest'
import { parseStart } from './countdown.js'

afterEach(() => vi.unstubAllEnvs())

/* The start is a local date and time (widgets.md rule 134). Samoa moved across the date line at the
 * end of 2011-12-29, so 2011-12-30 has no local time there. It is still a real calendar date, so
 * `parseStart` keeps it (ADR 0042). Node reads a changed `TZ` at once. */
describe('parseStart: a day that the time zone skipped', () => {
  it('keeps a start on 2011-12-30 in Pacific/Apia', () => {
    vi.stubEnv('TZ', 'Pacific/Apia')
    // Guard: the zone took effect and skips the day, or the test would prove nothing.
    expect(new Date(2011, 11, 30, 12, 0).getDate(), 'guard: Apia skips the 30th').toBe(31)

    const start = parseStart('2011-12-30T12:00')
    expect(start, 'a skipped day is not a wrong date').not.toBeNull()
    expect(start.toISOString()).toBe('2011-12-30T22:00:00.000Z')
  })

  it('still refuses a day the month does not have in that zone', () => {
    vi.stubEnv('TZ', 'Pacific/Apia')
    expect(parseStart('2011-11-31T12:00')).toBeNull()
  })
})
