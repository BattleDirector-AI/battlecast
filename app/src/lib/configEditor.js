/* Pure editor operations over an overlay config (#34 config UI). Each returns a
 * NEW normalized config, so the Svelte editor can assign the result to `$state`
 * and stay reactive, and so the logic is trivially unit-testable without a DOM.
 * The config shape is the contract from app/src/lib/overlayConfig.js. */

import {
  normalizeConfig,
  normalizeClassColors,
  normalizeClassTags,
  normalizeThemePreset,
  normalizeNameStyle,
  MIN_CANVAS,
  finiteOrNull,
  TEXT_SCALE_MIN,
  normalizeTextScale,
  textScaleFactor,
  textRowFactor,
  rendersText,
  normalizeInfoLine,
  INFO_LINES_MAX,
  normalizeSlides,
  normalizeSlidesText,
} from './overlayConfig.js'

/** Clamp a widget's geometry so it stays a sane box within the given canvas. */
function clampGeometry(w, canvas) {
  const width = Math.max(16, Math.min(w.w, canvas.w))
  const height = Math.max(16, Math.min(w.h, canvas.h))
  return {
    ...w,
    w: width,
    h: height,
    x: Math.max(0, Math.min(w.x, canvas.w - width)),
    y: Math.max(0, Math.min(w.y, canvas.h - height)),
  }
}

/** A widget away from text size 100 remembers its 100 geometry (`textScaleOrigin`,
 *  overlay-config.md rule 41a). After an editor geometry edit, move ONLY the parts of the origin
 *  the broadcaster asked to change, and only when the stored (clamped) value changed: a new x or
 *  y moves that part as is, a new w moves the origin's w (÷ the scale), a new h its h (÷ the row
 *  factor). A vertical-only drag, a zero-pixel jitter, or an x/y the keep-on-canvas clamp moved on
 *  its own leaves the other parts alone. `prev` is the widget the edit started from: for a preview
 *  drag that is the widget at pointerdown, so the whole drag is one edit and a drag away and back
 *  leaves the origin as it was (rule 41c). */
function trackOrigin(prev, placed, parts) {
  if (placed.textScale === TEXT_SCALE_MIN || !placed.textScaleOrigin) return placed
  const origin = { ...(prev.textScaleOrigin ?? placed.textScaleOrigin) }
  if (parts.x && placed.x !== prev.x) origin.x = placed.x
  if (parts.y && placed.y !== prev.y) origin.y = placed.y
  if (parts.w && placed.w !== prev.w) origin.w = Math.round(placed.w / textScaleFactor(placed.textScale))
  if (parts.h && placed.h !== prev.h) origin.h = Math.round(placed.h / textRowFactor(placed.textScale))
  return { ...placed, textScaleOrigin: origin }
}

/** Set one geometry/visibility/z field on a widget. */
export function setWidgetField(config, key, field, value) {
  const next = normalizeConfig(config)
  if (!next.widgets[key]) return next
  const prev = next.widgets[key]
  const placed = clampGeometry({ ...prev, [field]: value }, next.canvas)
  next.widgets[key] = trackOrigin(prev, placed, { [field]: true })
  return next
}

/** Set a widget's text size in percent (overlay-config.md rule 41). Leaving 100 records the
 *  widget's 100 geometry as `textScaleOrigin`; every other size is computed from that origin
 *  (never chained from the previous size, so no rounding drift): w × the scale, h × the row
 *  factor, then kept on canvas. Going back to 100 restores the origin exactly and drops it. */
export function setWidgetTextScale(config, key, size) {
  const next = normalizeConfig(config)
  const w = next.widgets[key]
  if (!w || !rendersText(key)) return next
  const percent = normalizeTextScale(size)
  if (percent === w.textScale) return next
  // A profile can be away from 100 without an origin (hand-edited, or saved before origins
  // existed): derive one from the current geometry.
  const origin =
    w.textScale === TEXT_SCALE_MIN
      ? { x: w.x, y: w.y, w: w.w, h: w.h }
      : w.textScaleOrigin ?? {
          x: w.x,
          y: w.y,
          w: Math.round(w.w / textScaleFactor(w.textScale)),
          h: Math.round(w.h / textRowFactor(w.textScale)),
        }
  const rest = { ...w }
  delete rest.textScaleOrigin
  next.widgets[key] =
    percent === TEXT_SCALE_MIN
      ? clampGeometry({ ...rest, textScale: percent, ...origin }, next.canvas)
      : clampGeometry(
          {
            ...rest,
            textScale: percent,
            x: origin.x,
            y: origin.y,
            w: Math.round(origin.w * textScaleFactor(percent)),
            h: Math.round(origin.h * textRowFactor(percent)),
            textScaleOrigin: origin,
          },
          next.canvas,
        )
  return next
}

/** Move a widget to an absolute (x, y), clamped onto the canvas. `from` is the widget where a
 *  preview drag began (rule 41c); without it the edit starts from the current widget. */
export function moveWidget(config, key, x, y, from) {
  const next = normalizeConfig(config)
  if (!next.widgets[key]) return next
  const prev = next.widgets[key]
  next.widgets[key] = trackOrigin(from ?? prev, clampGeometry({ ...prev, x, y }, next.canvas), { x: true, y: true })
  return next
}

/** Resize a widget to (w, h), clamped. `from` as for `moveWidget`. */
export function resizeWidget(config, key, w, h, from) {
  const next = normalizeConfig(config)
  if (!next.widgets[key]) return next
  const prev = next.widgets[key]
  next.widgets[key] = trackOrigin(from ?? prev, clampGeometry({ ...prev, w, h }, next.canvas), { w: true, h: true })
  return next
}

/** Resize the canvas (patch `{ w?, h? }`), then re-clamp every widget so nothing
 *  is left hanging off a now-smaller canvas. */
export function setCanvas(config, patch) {
  const next = normalizeConfig(config)
  const toEdge = (v, fallback) => {
    // Anything that isn't a valid number (blank/absent included) keeps the current
    // edge, so clearing the field mid-edit doesn't snap the canvas (and every widget)
    // down to the minimum.
    return Math.max(MIN_CANVAS, Math.round(finiteOrNull(v) ?? fallback))
  }
  const canvas = {
    w: toEdge(patch?.w, next.canvas.w),
    h: toEdge(patch?.h, next.canvas.h),
  }
  next.canvas = canvas
  for (const key of Object.keys(next.widgets)) {
    next.widgets[key] = clampGeometry(next.widgets[key], canvas)
  }
  return next
}

export function setWidgetVisible(config, key, visible) {
  return setWidgetField(config, key, 'visible', !!visible)
}

/** Toggle a widget's opt-in auto-hide (only meaningful for widgets that support it). */
export function setWidgetHideWhenIdle(config, key, hide) {
  return setWidgetField(config, key, 'hideWhenIdle', !!hide)
}

/** Patch the logoRotation block (perSlotSeconds, order, images). */
export function setLogoRotation(config, patch) {
  const next = normalizeConfig(config)
  next.logoRotation = { ...next.logoRotation, ...patch }
  return next
}

export function addLogoImage(config, url) {
  const next = normalizeConfig(config)
  const images = [...(next.logoRotation.images || [])]
  if (url && typeof url === 'string' && !images.includes(url)) images.push(url)
  next.logoRotation = { ...next.logoRotation, images }
  return next
}

export function removeLogoImage(config, url) {
  const next = normalizeConfig(config)
  next.logoRotation = {
    ...next.logoRotation,
    images: (next.logoRotation.images || []).filter((u) => u !== url),
  }
  return next
}

/** Reorder the image at `index` by `delta` (+1 down / -1 up); no-op at the edges. */
export function moveLogoImage(config, index, delta) {
  const next = normalizeConfig(config)
  const images = [...(next.logoRotation.images || [])]
  const target = index + delta
  if (index < 0 || index >= images.length || target < 0 || target >= images.length) return next
  ;[images[index], images[target]] = [images[target], images[index]]
  next.logoRotation = { ...next.logoRotation, images }
  return next
}

export function setProducerSrc(config, src) {
  const next = normalizeConfig(config)
  next.producer = { ...next.producer, src: src || '' }
  return next
}

/** Add or edit a freeform class-color override (rules 32-33, ADR 0010). `className` is
 *  normalized by `normalizeConfig` on the way out, so editing an existing class
 *  (any casing/whitespace) overwrites its one entry rather than adding a second. A
 *  malformed `hex` is silently dropped by that same normalization. */
export function setClassColor(config, className, hex) {
  const next = normalizeConfig(config)
  next.theme = {
    ...next.theme,
    classColors: normalizeClassColors({ ...next.theme.classColors, [className]: hex }),
  }
  return next
}

/** Remove one class-color override, leaving the others untouched. */
export function removeClassColor(config, className) {
  const next = normalizeConfig(config)
  const key = String(className ?? '').trim().toLowerCase()
  const classColors = { ...next.theme.classColors }
  delete classColors[key]
  next.theme = { ...next.theme, classColors }
  return next
}

/** The info panel's own lines (overlay-config.md rules 52-53). Each helper applies rule 52's
 *  trimming and 120-character cut, and refuses (returns the config with `lines` unchanged) a
 *  line that is blank or equal to another stored line, and an 11th line. */
function withInfoLines(config, edit) {
  const next = normalizeConfig(config)
  const info = next.widgets.info
  if (!info) return next
  const lines = edit(info.lines)
  if (lines) next.widgets.info = { ...info, lines }
  return next
}

/** Append a line to the end of the info panel's `lines`. */
export function addInfoLine(config, text) {
  return withInfoLines(config, (lines) => {
    const line = normalizeInfoLine(text)
    if (line === null || lines.includes(line) || lines.length >= INFO_LINES_MAX) return null
    return [...lines, line]
  })
}

/** Replace the line at `index` in place. */
export function setInfoLine(config, index, text) {
  return withInfoLines(config, (lines) => {
    const line = normalizeInfoLine(text)
    if (index < 0 || index >= lines.length || line === null) return null
    if (lines.some((other, i) => i !== index && other === line)) return null
    return lines.map((other, i) => (i === index ? line : other))
  })
}

/** Remove the line at `index`; the lines after it move up one place. */
export function removeInfoLine(config, index) {
  return withInfoLines(config, (lines) =>
    index >= 0 && index < lines.length ? lines.filter((_, i) => i !== index) : null,
  )
}

/** Set the overlay-wide class-tag setting (overlay-config rule 48); an unknown value
 *  normalizes to `auto`. Touches nothing else, `theme.classColors` included. */
export function setClassTags(config, value) {
  const next = normalizeConfig(config)
  next.theme = { ...next.theme, classTags: normalizeClassTags(value) }
  return next
}

/** Set the overlay-wide driver name style (overlay-config rule 43); anything unknown is
 *  `short`. Touches nothing else: no geometry, no other theme key. */
export function setNameStyle(config, value) {
  const next = normalizeConfig(config)
  next.theme = { ...next.theme, nameStyle: normalizeNameStyle(value) }
  return next
}

/** Set one field of the profile's `slides` section (overlay-config.md rules 73-81), normalized as rule 73 says. Every other key of `slides` is kept. */
export function setSlidesField(config, field, text) {
  const next = normalizeConfig(config)
  next.slides = normalizeSlides({ ...next.slides, [field]: text })
  return next
}

/** Add a round to the end of the Schedule slide's list (overlay-config.md rule 80). A round with no
 *  text, or a round after the 24th, adds nothing. */
export function addScheduleRound(config, round) {
  return setSlidesField(config, 'schedule', [...normalizeConfig(config).slides.schedule, round])
}

/** Change the `date` or the `track` of one round (rule 80). A text that leaves the round with no
 *  text changes nothing: only `removeScheduleRound` deletes a round. */
export function setScheduleRound(config, index, field, text) {
  const next = normalizeConfig(config)
  const rounds = next.slides.schedule.map((round, i) => (i === index ? { ...round, [field]: text } : round))
  const changed = rounds[index]
  if (!changed || !(normalizeSlidesText(changed.date) || normalizeSlidesText(changed.track))) return next
  next.slides = normalizeSlides({ ...next.slides, schedule: rounds })
  return next
}

/** Remove one round (rule 80). The next round stays the same round; when the next round itself goes,
 *  the round after it becomes the next. */
export function removeScheduleRound(config, index) {
  const next = normalizeConfig(config)
  const { schedule, scheduleNext } = next.slides
  next.slides = normalizeSlides({
    ...next.slides,
    schedule: schedule.filter((_, i) => i !== index),
    scheduleNext: index + 1 < scheduleNext ? scheduleNext - 1 : scheduleNext,
  })
  return next
}

/** Add a person to the end of the Intro slide's crew (overlay-config.md rule 81). A person with no
 *  name, or a person after the 12th, adds nothing. */
export function addCrewMember(config, person) {
  return setSlidesField(config, 'crew', [...normalizeConfig(config).slides.crew, person])
}

/** Change the `role` or the `name` of one person (rule 81). A blank name changes nothing: only
 *  `removeCrewMember` deletes a person. */
export function setCrewMember(config, index, field, text) {
  const next = normalizeConfig(config)
  if (field === 'name' && !normalizeSlidesText(text)) return next
  const crew = next.slides.crew.map((person, i) => (i === index ? { ...person, [field]: text } : person))
  next.slides = normalizeSlides({ ...next.slides, crew })
  return next
}

/** Remove one person (rule 81). */
export function removeCrewMember(config, index) {
  return setSlidesField(config, 'crew', normalizeConfig(config).slides.crew.filter((_, i) => i !== index))
}

/** The overlay-wide look preset (overlay-config rules 58, 62); anything unknown is `modern`. */
export function setThemePreset(config, value) {
  const next = normalizeConfig(config)
  next.theme = { ...next.theme, preset: normalizeThemePreset(value) }
  return next
}

export function setProfileName(config, name) {
  const next = normalizeConfig(config)
  next.name = String(name || '')
  return next
}

/**
 * Build the OBS Browser Source URL for a saved profile:
 * `<origin>/all?profile=<name>&src=<producer>`. Omits params that are empty.
 */
export function buildObsUrl({ origin = '', profileName = '', producerSrc = '' } = {}) {
  const params = new URLSearchParams()
  if (profileName) params.set('profile', profileName)
  if (producerSrc) params.set('src', producerSrc)
  const qs = params.toString()
  return `${origin}/all${qs ? `?${qs}` : ''}`
}
