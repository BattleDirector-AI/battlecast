/* The Intro keys of the profile's `slides` section (overlay-config.md rule 73, steps 10 and 11;
 * ADR 0045). Each case feeds `normalizeConfig` a raw profile and reads the normalized section. */
import { describe, it, expect } from 'vitest'
import { normalizeConfig, DEFAULT_CONFIG } from './overlayConfig.js'

const sl = (slides) => normalizeConfig({ slides }).slides
const people = (n) => Array.from({ length: n }, (_, i) => ({ role: `Role ${i + 1}`, name: `Name ${i + 1}` }))

describe('crew defaults (rule 73)', () => {
  it('no people, and the BROADCAST TEAM heading', () => {
    for (const out of [DEFAULT_CONFIG.slides, sl(undefined), sl(null), sl([]), sl({ series: 'GT Cup' })]) {
      expect(out.crew).toEqual([])
      expect(out.crewHeading).toBe('BROADCAST TEAM')
    }
  })
})

describe('slides.crew (rule 73, step 10)', () => {
  it('keeps each person as role and name text, trimmed and cut to 80 characters', () => {
    const out = sl({ crew: [{ role: ' Director ', name: '  Ana Ruiz ', photo: 'a.png' }, { role: 'r'.repeat(90), name: 'n'.repeat(90) }] })
    expect(out.crew).toEqual([
      { role: 'Director', name: 'Ana Ruiz' },
      { role: 'r'.repeat(80), name: 'n'.repeat(80) },
    ])
  })

  it('keeps a person with no role, and drops one with no name', () => {
    const out = sl({ crew: [{ name: 'Ana' }, { role: 5, name: 'Ben' }, { role: 'Producer' }, { role: 'Host', name: '  ' }, { role: 'Host', name: 7 }] })
    expect(out.crew).toEqual([{ role: '', name: 'Ana' }, { role: '', name: 'Ben' }])
  })

  it('drops an entry that is not an object, then keeps the first 12 people', () => {
    expect(sl({ crew: [null, 'Ana', 3, ['Host', 'Ana'], ...people(14)] }).crew).toEqual(people(12))
  })

  it('keeps two people with the same role, and the same person in two roles', () => {
    const crew = [{ role: 'Commentator', name: 'Ana' }, { role: 'Commentator', name: 'Ben' }, { role: 'Producer', name: 'Ana' }]
    expect(sl({ crew }).crew).toEqual(crew)
  })

  it('a value that is not an array gives no people', () => {
    for (const bad of [null, 'Ana', 3, { host: 'Ana' }]) expect(sl({ crew: bad }).crew, JSON.stringify(bad)).toEqual([])
  })
})

describe('slides.crewHeading (rule 73, step 11)', () => {
  it('is text, and a blank or non-string value gives the default', () => {
    expect(sl({ crewHeading: '  Your hosts ' }).crewHeading).toBe('Your hosts')
    expect(sl({ crewHeading: 'x'.repeat(90) }).crewHeading).toBe('x'.repeat(80))
    for (const bad of ['', '   ', null, 5]) expect(sl({ crewHeading: bad }).crewHeading).toBe('BROADCAST TEAM')
  })
})
