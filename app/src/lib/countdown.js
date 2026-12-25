// The Countdown slide's clock maths (widgets.md rules 134–135, ADR 0042). Pure and DOM-free.

const START_FORM = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

/** The local `Date` of a `YYYY-MM-DDTHH:MM` start that names a real date and time, or `null`.
 *  The date is built with `setFullYear`, because `new Date(y, …)` reads the years 0 to 99 as
 *  1900 to 1999 (ADR 0042, decision 12). */
export function parseStart(start) {
  const m = typeof start === 'string' ? START_FORM.exec(start) : null
  if (!m) return null
  const [y, mo, d, h, min] = m.slice(1).map(Number)
  if (mo < 1 || mo > 12 || h > 23 || min > 59) return null
  // A day the month does not have rolls over into the next month. The check uses UTC, so a
  // calendar day that a zone skipped still counts as a real date.
  const day = new Date(0)
  day.setUTCFullYear(y, mo - 1, d)
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) {
    return null
  }
  const date = new Date(0)
  date.setFullYear(y, mo - 1, d)
  date.setHours(h, min, 0, 0)
  return date
}

/** The whole seconds left until the start, rounded up (rule 134). Zero or less means started. */
export function remainingSeconds(startMs, nowMs) {
  return Math.ceil((startMs - nowMs) / 1000)
}

const pad2 = (n) => String(n).padStart(2, '0')

/** The timer text for `n >= 1` whole seconds (rule 135): `MM:SS`, `H:MM:SS` or
 *  `D DAY(S) H:MM:SS`. */
export function formatCountdown(n) {
  const days = Math.floor(n / 86400)
  const rest = n % 86400
  const h = Math.floor(rest / 3600)
  const m = Math.floor((rest % 3600) / 60)
  const s = rest % 60
  if (days > 0) return `${days} ${days === 1 ? 'DAY' : 'DAYS'} ${h}:${pad2(m)}:${pad2(s)}`
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}`
  return `${pad2(m)}:${pad2(s)}`
}
