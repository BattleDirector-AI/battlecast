import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import CountdownSlide from './CountdownSlide.svelte'

/* The starting line has a fallback, as the slide's other fields do (#496). The page always gives a
 * normalized `slides`, so only a direct render can reach a missing or empty `startedText`. */
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const line = (slides) => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 20, 19, 0, 1))
  const { container } = render(CountdownSlide, { slides: { start: '2026-11-20T19:00', ...slides } })
  return container.querySelector('[data-testid="countdown-started"]')?.textContent
}

describe('Countdown slide: the starting line', () => {
  it('shows the default text when the field is missing or empty', () => {
    expect(line({})).toBe('STARTING NOW')
    cleanup()
    expect(line({ startedText: '' })).toBe('STARTING NOW')
  })

  it('shows the typed text', () => {
    expect(line({ startedText: 'GREEN FLAG' })).toBe('GREEN FLAG')
  })
})
