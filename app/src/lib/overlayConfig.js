/* Overlay configuration contract + loader for the `/all` render page.
 *
 * This module is the SOURCE OF TRUTH for the battlecast overlay config contract
 * pinned by the #32 spike decision
 * (docs/decisions/0001-overlay-config-and-asset-persistence.md). It is the READ
 * side (#16): the render page only ever reads config; the config UI (#34) is the
 * only writer. #33 (logo rotation) consumes the same contract.
 *
 * Design notes:
 * - Geometry model is ABSOLUTE PX against a fixed 1920x1080 canvas (LMU's supported
 *   resolution). The stage is scaled uniformly to the viewport by the render page,
 *   so a broadcaster gets the same layout at any Browser Source size.
 * - `loadConfig()` mirrors `resolveSrc()` in ./sseClient.js and
 *   resolves with precedence: explicit URL params -> fetched profile JSON ->
 *   built-in default. Nothing provided => default layout, so existing `/all` users
 *   are unbroken.
 * - Loading follows the spec's best-effort ethos: a missing/malformed profile logs
 *   a warning and falls back rather than rendering blank or throwing.
 */

import { DEFAULT_SRC } from './sseClient.js'
import { CLASS_TAGS_VALUES } from './classTags.js'
import { THEME_PRESETS, THEME_MODERN } from './theme.js'
import { parseStart } from './countdown.js'

/** Config contract version, numbered independently of the app release and the
 *  spec `schemaVersion`. */
export const CONFIG_VERSION = '1'

/** The DEFAULT layout canvas (LMU's documented resolution). Widget geometry is
 *  absolute px within the canvas. The canvas size is configurable per profile
 *  (`config.canvas`), defaulting to this; render pages scale it to the viewport. */
export const OVERLAY_CANVAS = Object.freeze({ w: 1920, h: 1080 })

/** Smallest sensible canvas edge — guards the scale math against zero/absurd sizes. */
export const MIN_CANVAS = 320

/** #26 on-board HUD extras — only the on-board HUD reads these, but they're normalized
 *  onto every widget (like `classDisplay`) for a uniform shape. Additive + defaulted, so
 *  no `configVersion` bump.
 *   - `speedUnit`: display unit for the speed readout, `'kmh'` (default) or `'mph'`. The
 *     producer emits `speed` in canonical km/h (spec/v1/SPEC.md `subject.telemetry`); the
 *     widget converts to mph when selected.
 *   - `driverInfo`: which on-camera driver/vehicle identity fields the HUD shows — each of
 *     `name` / `number` / `position` / `class` / `make` / `model` toggled independently
 *     (name+number+position on by default). `number`/`make`/`model` come from the additive `vehicle` spec fields.
 *   - `waitForLowerThird`: when true (default), the HUD keeps the driver name out of two
 *     places at once: it holds off entirely while the driver lower-third (#21) shows a
 *     `dwell` card and reveals when the card wipes out, and under a `persistent` card it
 *     holds back only its identity strip (widgets rule 24). Only applies in `/all` (where both
 *     widgets coexist); the standalone `/onboard` route has no lower-third to wait for. */
export const ONBOARD_DEFAULTS = Object.freeze({
  speedUnit: 'kmh',
  waitForLowerThird: true,
  driverInfo: Object.freeze({
    name: true,
    number: true,
    position: true,
    class: false,
    make: false,
    model: false,
  }),
})

/** Built-in default layout — reproduces today's side-by-side `/all` arrangement
 *  (tower in the left column, battle box as an upper band to its right) so existing
 *  users are not broken when no configuration is supplied. `logos` defaults hidden. */
export const DEFAULT_CONFIG = Object.freeze({
  configVersion: CONFIG_VERSION,
  name: 'default',
  producer: { src: DEFAULT_SRC },
  canvas: { w: OVERLAY_CANVAS.w, h: OVERLAY_CANVAS.h },
  widgets: {
    // Default widget widths match each component's intrinsic width (tower 400px,
    // battle 440px) so the config editor's drag box lines up with what renders.
    // `hideWhenIdle` defaults off, so widgets that support it keep showing their
    // idle placeholder unless the broadcaster opts in.
    // Every widget carries the full field set — geometry + `hideWhenIdle` + the
    // lower-third trigger knobs (`trigger`, `dwellSeconds`, `showOnConnect`) — so
    // the normalized shape matches this default exactly. Only the lower-third
    // widgets (driver #21, qualifying #22) actually read the trigger knobs.
    tower: {
      visible: true, x: 24, y: 24, w: 400, h: 900, z: 1, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    battle: {
      visible: true, x: 448, y: 24, w: 440, h: 220, z: 2, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      hideDuringReplay: false,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    logos: {
      visible: false, x: 1560, y: 900, w: 320, h: 140, z: 3, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Driver lower-third (#21): a wide, short identity name-tag near the bottom of
    // the canvas. It self-manages fire/dwell/hide, so it renders nothing between
    // camera cuts even while `visible`.
    driver: {
      visible: true, x: 48, y: 900, w: 620, h: 96, z: 4, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Qualifying / sector lower-third (#22): a wide timing bar for the on-camera
    // subject (best/last lap, sectors, and target/delta when present). Offset
    // vertically above the driver name-tag so the two bottom lower-thirds don't
    // overlap. Mode-gated (`modes`) with an independent class-best flash
    // (`fireOnClassBest`); it self-manages fire/dwell/hide like the driver card.
    // `h` 120 holds the plate, which is 116.3px tall at text size 100 in Chromium (#486); the
    // slot still ends at 888, 12px above the driver slot.
    qualifying: {
      visible: true, x: 48, y: 768, w: 840, h: 120, z: 5, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Race Control — flag / FCY / Safety-Car status (#25): a top-of-canvas status
    // bar, clear of the left-column tower and the battle box beside it. Not a
    // lower-third and not class-aware: the trigger knobs (trigger/dwellSeconds/
    // showOnConnect/fireOnClassBest), `modes`, and `classDisplay` are all INERT
    // for this widget — carried only for a uniform widget shape. It renders
    // whenever visible and there is session content, in every mode.
    racecontrol: {
      visible: true, x: 900, y: 24, w: 360, h: 44, z: 6, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['race', 'qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // On-board HUD — the on-camera subject's live inputs (#26): a bottom-centre,
    // content-sized over-camera strip (throttle/brake bars + speed + gear). Not a
    // lower-third and not class-aware: the trigger knobs (trigger/dwellSeconds/
    // showOnConnect/fireOnClassBest), `modes`, and `classDisplay` are all INERT for
    // this widget — carried only for a uniform widget shape. It reads the subject's
    // telemetry every tick and renders whenever visible and there is identity or
    // telemetry content (its own guard), else it idles (draws nothing). `speedUnit`
    // is the one onboard-specific knob it DOES read: the display unit for the `speed`
    // readout (`'kmh'` | `'mph'`); the producer emits canonical km/h and the widget
    // converts to mph when selected.
    onboard: {
      visible: true, x: 760, y: 960, w: 400, h: 96, z: 7, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 6, showOnConnect: true,
      modes: ['race', 'qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Race update box (#27, overlay-config rule 50): one producer race event at a time,
    // top-right clear of Race Control. Reads only `dwellSeconds` (its own default 8 and
    // [2, 60] range, applied in normalizeConfig), plate opacity and text size; the other
    // knobs are inert, carried for a uniform widget shape. Draws nothing with no card up.
    updates: {
      visible: true, x: 1376, y: 24, w: 520, h: 120, z: 8, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 8, showOnConnect: true,
      modes: ['race', 'qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Info panel (#62, overlay-config rule 52): the event header and one rotating line,
    // bottom right above the logo slot. Reads `dwellSeconds` (rule 50's range, applied in
    // normalizeConfig), `lines` (its own, carried by this widget only), plate opacity and
    // text size; the other knobs are inert. Draws nothing with nothing to show.
    info: {
      visible: true, x: 1200, y: 816, w: 696, h: 72, z: 9, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 8, showOnConnect: true,
      modes: ['race', 'qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      lines: [], weatherCard: false,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Weather box (#208, overlay-config rule 55): the producer's air/track temperature and
    // conditions, top centre under Race Control. Reads `tempUnit`, plate opacity and text
    // size; the other knobs are inert. Draws nothing without weather.
    weather: {
      visible: true, x: 900, y: 80, w: 360, h: 44, z: 10, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 8, showOnConnect: true,
      modes: ['race', 'qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
    // Replay badge (#60, overlay-config rule 70): `REPLAY` while the producer's `mode` is
    // `replay`, top right under the race update box. Reads plate opacity and text size; the
    // other knobs are inert. Draws nothing outside a replay.
    replay: {
      visible: true, x: 1656, y: 168, w: 240, h: 56, z: 11, hideWhenIdle: false,
      trigger: 'dwell', dwellSeconds: 8, showOnConnect: true,
      modes: ['race', 'qualifying', 'practice'], fireOnClassBest: true,
      classDisplay: 'inline', speedUnit: 'kmh', tempUnit: 'c',
      waitForLowerThird: true,
      driverInfo: { ...ONBOARD_DEFAULTS.driverInfo },
      towerMetrics: { interval: true, pit: false, tire: false, fuel: false, lapFlash: true },
      maxRows: 'auto', plateAlpha: 0.82, idleGraceSeconds: 5, textScale: 100,
      cycle: { enabled: true, perPageSeconds: 8, pinTop: 3, pinScope: 'overall', pinSubject: true },
    },
  },
  logoRotation: { images: [], perSlotSeconds: 8, order: 'sequential' },
  // `classColors` (rule 32, ADR 0010): a freeform broadcaster override map, class-name key
  // (normalized like `vehicle_class` elsewhere) -> 6-digit hex. Empty by default — no override,
  // no seeded/curated entries. `classTags` (overlay-config rule 47, ADR 0022): `auto` follows
  // the producer's `session.multiclass`; `show` / `hide` override it.
  // `preset` (rule 58, ADR 0026): the overlay-wide look — `modern`, `vintage70` or `vintage80`.
  // `nameStyle` (rule 42, ADR 0038): every widget's driver names, `short` (E.JAC) or `full`.
  theme: { preset: 'modern', classColors: {}, classTags: 'auto', nameStyle: 'short' },
  // Overlay-wide motion opt-out. The overlay animates by default (see lib/motion.js —
  // OBS/CEF reports reduced-motion, which must NOT silently kill the reveals); set true
  // to turn transitions down. A `?motion=` URL param overrides this per Browser Source.
  reducedMotion: false,
  // The broadcaster's slide content (overlay-config rule 73, ADR 0041): one top-level section,
  // not a widget, that the Event slide (`/event`) reads. Later slides add their own keys here.
  slides: {
    series: '',
    round: '',
    track: '',
    logo: '',
    start: '',
    startedText: 'STARTING NOW',
    schedule: [],
    scheduleNext: 1,
    scheduleHeading: 'SCHEDULE',
    crew: [],
    crewHeading: 'BROADCAST TEAM',
  },
})

/** Lower-third trigger defaults (see docs/decisions/0002-lower-third-widgets.md).
 *  Normalized onto every widget like `hideWhenIdle`, but only the lower-third
 *  widgets (driver #21, qualifying #22) read them; the geometry-only widgets
 *  ignore them. Additive + defaulted, so no `configVersion` bump. */
export const LOWER_THIRD_DEFAULTS = Object.freeze({
  trigger: 'dwell',
  dwellSeconds: 6,
  showOnConnect: true,
})

/** #22 qualifying/sector lower-third extras (see docs/decisions/0002-…). `modes`
 *  are the session modes it dwells on every camera cut; `fireOnClassBest` toggles
 *  the independent "fastest lap" flash the producer's `notable.class_best_lap`
 *  flag drives. Normalized onto every widget (like the trigger knobs), but only the
 *  qualifying widget reads them. */
export const QUALIFYING_DEFAULTS = Object.freeze({
  modes: Object.freeze(['qualifying', 'practice']),
  fireOnClassBest: true,
})

/** #28 standings-tower extra: `classDisplay` selects how the tower lays out a
 *  multi-class field — `'inline'` (one overall-position list, each row badged with
 *  its class position) or `'grouped'` (per-class sections in registry order, with
 *  positions restarting within each class). Normalized onto every widget for a
 *  uniform shape, but only the tower reads it. Additive + defaulted, so no
 *  `configVersion` bump. */
export const TOWER_DEFAULTS = Object.freeze({
  classDisplay: 'inline',
})

/** Battle box exit grace (overlay-config.md rule 36, ADR 0013): how long an ended battle
 *  stays on screen before the box goes idle. Only the battle box reads it; normalized onto
 *  every widget for a uniform shape. */
export const BATTLE_DEFAULTS = Object.freeze({
  idleGraceSeconds: 5,
})
export const IDLE_GRACE_MAX_SECONDS = 30

/** A finite number clamped to [0, IDLE_GRACE_MAX_SECONDS]; anything else (a string
 *  included — no coercion) is the fallback. */
export function normalizeGraceSeconds(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.min(IDLE_GRACE_MAX_SECONDS, value))
}

/** Widgets whose class-aware layout the config UI surfaces a `classDisplay` control
 *  for. Just the standings tower today. */
export const TOWER_KEYS = Object.freeze(['tower'])

/** Whether a widget is the class-aware standings tower (so the config UI surfaces
 *  its `classDisplay` control). */
export function isTower(key) {
  return TOWER_KEYS.includes(key)
}

/** Richer-tower metrics (slice 3 of #20 → follow-on to #28): which additive
 *  per-vehicle metrics the standings tower surfaces, each toggled independently.
 *  Only the tower reads this, but it's normalized onto every widget (like
 *  `classDisplay` / `driverInfo`) for a uniform shape. Additive + defaulted, so no
 *  `configVersion` bump.
 *   - `interval`: the interval-to-car-ahead column (`interval_ahead`) — ON by default,
 *     the headline LMU-tower upgrade beside the existing gap-to-leader.
 *   - `pit` / `tire` / `fuel`: the endurance-strategy indicators (pit_stops + in_pit,
 *     tire_compound + tire_wear, fuel) — OFF by default, opt-in extra density. */
export const TOWER_METRICS_DEFAULTS = Object.freeze({
  interval: true,
  pit: false,
  tire: false,
  fuel: false,
  // #207 lap-time flash over the gap cell (widgets.md rules 40-42) — on by default.
  lapFlash: true,
})

/** The tower-metric toggles, in render order. */
export const TOWER_METRIC_FIELDS = Object.freeze(['interval', 'pit', 'tire', 'fuel', 'lapFlash'])

/** Coerce an arbitrary `towerMetrics` into the full `{interval,pit,tire,fuel,lapFlash}` boolean
 *  shape, filling missing/garbage fields from `fallback`. */
function normalizeTowerMetrics(value, fallback) {
  const src = value && typeof value === 'object' ? value : {}
  const out = {}
  for (const field of TOWER_METRIC_FIELDS) {
    out[field] = typeof src[field] === 'boolean' ? src[field] : !!fallback[field]
  }
  return out
}

/** Tower overflow — pinned-rows + cycling config (spec .ai/spec/what/tower-overflow.md,
 *  ADR 0003). Only the standings tower reads `maxRows` / `cycle`, but they're normalized
 *  onto every widget (like `classDisplay` / `towerMetrics`) for a uniform shape. Additive
 *  + defaulted, so no `configVersion` bump. `maxRows` is `'auto'` (fit the configured
 *  height) or an integer cap; `cycle` configures the pinned rows + cycling window. */
export const MAXROWS_DEFAULT = 'auto'
export const PIN_SCOPES = Object.freeze(['overall', 'class'])
export const CYCLE_DEFAULTS = Object.freeze({
  enabled: true,
  perPageSeconds: 8,
  pinTop: 3,
  pinScope: 'overall',
  pinSubject: true,
})

/** Coerce `maxRows` to `'auto'` or a positive integer, else the fallback. */
function normalizeMaxRows(value, fallback) {
  if (value === 'auto') return 'auto'
  const n = Number(value)
  if (Number.isFinite(n) && n >= 1) return Math.floor(n)
  return fallback ?? MAXROWS_DEFAULT
}

/** Coerce an arbitrary `cycle` into the full shape, filling from `fallback`.
 *  `perPageSeconds` keeps whatever positive value is configured — the tower applies the
 *  readability floor at render time (towerCycle.clampPerPageSeconds), not here. */
function normalizeCycle(value, fallback) {
  const src = value && typeof value === 'object' ? value : {}
  const pps = Number(src.perPageSeconds)
  const pinTop = Number(src.pinTop)
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : fallback.enabled,
    perPageSeconds: Number.isFinite(pps) && pps > 0 ? pps : fallback.perPageSeconds,
    pinTop: Number.isFinite(pinTop) && pinTop >= 0 ? Math.floor(pinTop) : fallback.pinTop,
    pinScope: PIN_SCOPES.includes(src.pinScope) ? src.pinScope : fallback.pinScope,
    pinSubject: typeof src.pinSubject === 'boolean' ? src.pinSubject : fallback.pinSubject,
  }
}

/** Parse a `?metrics=` comma list (`interval,pit,tire,fuel,lapflash`) from the standalone
 *  `/tower` route into the toggle shape — listed metrics on, the rest off. An
 *  absent/empty param, or one naming no known toggle, returns null so the caller falls back
 *  to the profile's metrics (overlay-config rule 49); unknown names are dropped. Mirrors the
 *  0.6.0 `?unit=mph` standalone knob. */
export function parseTowerMetricsParam(raw) {
  if (raw == null || !String(raw).trim()) return null
  const on = new Set(splitList(raw).map((s) => s.toLowerCase()))
  const out = {}
  // Case-insensitive match, so the camelCase `lapFlash` is reachable as `lapflash`.
  for (const field of TOWER_METRIC_FIELDS) out[field] = on.has(field.toLowerCase())
  return Object.values(out).some(Boolean) ? out : null
}

/** The driver/vehicle identity fields the on-board HUD can show, in `/config` order. */
export const DRIVER_INFO_FIELDS = Object.freeze(['name', 'number', 'position', 'class', 'make', 'model'])

/** Coerce an arbitrary `driverInfo` into the full `{name,number,position,class,make,model}`
 *  boolean shape, filling missing/garbage fields from `fallback`. */
function normalizeDriverInfo(value, fallback) {
  const src = value && typeof value === 'object' ? value : {}
  const out = {}
  for (const field of DRIVER_INFO_FIELDS) {
    out[field] = typeof src[field] === 'boolean' ? src[field] : !!fallback[field]
  }
  return out
}

/** Valid `tempUnit` display values (overlay-config rule 54): °C (default) or °F. Exact match. */
export const TEMP_UNITS = Object.freeze(['c', 'f'])

/** Valid `speedUnit` display values. */
export const SPEED_UNITS = Object.freeze(['kmh', 'mph'])

/** Widgets whose speed-unit the config UI surfaces a control for. Just the on-board
 *  HUD today. */
export const ONBOARD_KEYS = Object.freeze(['onboard'])

/** Whether a widget is the on-board HUD (so the config UI surfaces its `speedUnit`
 *  control). */
export function isOnboard(key) {
  return ONBOARD_KEYS.includes(key)
}

/** Canonical widget keys in the layout contract, DERIVED from DEFAULT_CONFIG so it
 *  cannot drift from the real source of truth. `logos` is part of the contract for
 *  #33/#34 even though `/all` renders no logos component until #33 lands. */
export const WIDGET_KEYS = Object.freeze(Object.keys(DEFAULT_CONFIG.widgets))

/** Widgets that are subject-driven lower-thirds and therefore read the trigger
 *  knobs (`trigger`, `dwellSeconds`, `showOnConnect`). Driver (#21) today; the
 *  qualifying/sector lower-third (#22) joins here when it lands. */
export const LOWER_THIRD_KEYS = Object.freeze(['driver', 'qualifying'])

/** Whether a widget is a lower-third (so the config UI surfaces its trigger knobs). */
export function isLowerThird(key) {
  return LOWER_THIRD_KEYS.includes(key)
}

/** Widgets that paint one of the plate tokens and therefore read `plateAlpha`: the
 *  tower and battle box (panel + header bar), the driver/qualifying lower-third card,
 *  and the race-control/on-board header bar. `logos` composites its images straight
 *  over the video with no panel behind them. */
export const PLATE_WIDGET_KEYS = Object.freeze([
  'tower',
  'battle',
  'driver',
  'qualifying',
  'racecontrol',
  'onboard',
  'updates',
  'info',
  'weather',
  'replay',
])

/** Per-widget text size in percent (overlay-config.md rules 39-41, ADR 0043): a whole number
 *  from 100 to 200 in steps of 5. The three older presets load as these numbers (exact case). */
export const TEXT_SCALE_MIN = 100
export const TEXT_SCALE_MAX = 200
export const TEXT_SCALE_STEP = 5
const TEXT_SCALE_LEGACY = Object.freeze({ normal: 100, large: 115, larger: 130 })

/** Widgets that render text and so get a text-size control — every widget but `logos`. */
export const TEXT_WIDGET_KEYS = Object.freeze([
  'tower',
  'battle',
  'driver',
  'qualifying',
  'racecontrol',
  'onboard',
  'updates',
  'info',
  'weather',
  'replay',
])

/** Whether the config UI offers a text-size control for this widget. Withholding it is a
 *  UI decision only — `textScale` stays normalized onto every widget either way. */
export function rendersText(key) {
  return TEXT_WIDGET_KEYS.includes(key)
}

/** Normalize a `textScale` (rule 39): a valid number (rule 6) goes to the nearest step of 5,
 *  half-way up, then into 100..200; an older preset maps to its number; anything else is 100. */
export function normalizeTextScale(value) {
  if (typeof value === 'string' && Object.prototype.hasOwnProperty.call(TEXT_SCALE_LEGACY, value)) {
    return TEXT_SCALE_LEGACY[value]
  }
  const n = finiteOrNull(value)
  if (n === null) return TEXT_SCALE_MIN
  const stepped = Math.round(n / TEXT_SCALE_STEP) * TEXT_SCALE_STEP
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, stepped))
}

/** The scale for a normalized `textScale`: the percent ÷ 100 (rule 39a). */
export function textScaleFactor(textScale) {
  return normalizeTextScale(textScale) / 100
}

/** The row factor for a normalized `textScale`: the scale ÷ 1.3, never less than 1 (rule 39a).
 *  Up to 130 the rows already fit the text (ADR 0043). */
export function textRowFactor(textScale) {
  return Math.max(1, textScaleFactor(textScale) / 1.3)
}

/** Whether a widget renders a background plate (so the config UI surfaces its
 *  plate-opacity knob). Withholding the control is a UI decision only — `plateAlpha`
 *  stays normalized onto every widget either way. */
export function rendersPlate(key) {
  return PLATE_WIDGET_KEYS.includes(key)
}

/** Deep clone that works in Node >=17 / happy-dom (structuredClone) with a JSON
 *  fallback. DEFAULT_CONFIG is frozen, so callers must clone before mutating. */
function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value)
  return JSON.parse(JSON.stringify(value))
}

/** A valid number (rule 6, see `finiteOrNull`), else the provided default. A blank
 *  string, null, a boolean or an array is not read as a number, so it takes the default
 *  rather than the `0` / `1` / element value `Number()` would give it. */
function num(value, fallback) {
  return finiteOrNull(value) ?? fallback
}

/** Coerce to a finite number clamped to [0, 1], else the provided default. Accepts a
 *  number or a non-blank numeric string; null / '' / whitespace / booleans / other types
 *  fall back — `Number()` would turn several of those into a surprising 0 (a fully
 *  transparent plate) rather than the intended default. */
function clamp01(value, fallback) {
  const n = finiteOrNull(value)
  return n !== null ? Math.max(0, Math.min(1, n)) : fallback
}

/** A finite number, or a non-blank string `Number()` turns into one; else null. A blank
 *  string, null, a boolean or an array is not read as a number. */
export function finiteOrNull(value) {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN
  return Number.isFinite(n) ? n : null
}

/** Coerce a `modes` value to a clean string array, falling back to `fallback`.
 *  Accepts an array (trimmed non-empty strings) or a comma list; anything empty
 *  or malformed yields a fresh copy of the fallback so gating still works. */
function normalizeModes(value, fallback) {
  const list = Array.isArray(value) ? value : value != null ? String(value).split(',') : []
  const cleaned = list.map((s) => String(s).trim()).filter(Boolean)
  return cleaned.length ? cleaned : [...fallback]
}

/** Update card / info line dwell range (rules 50, 52): the `updates` and `info` widgets only. */
export const RANGED_DWELL_MIN = 2
export const RANGED_DWELL_MAX = 60
const RANGED_DWELL_KEYS = new Set(['updates', 'info'])

/** A widget's `dwellSeconds`: for `updates` and `info` a valid number in [2, 60] (rules 50,
 *  52), for every other widget any valid number above 0 (rule 46); else the fallback. */
function normalizeDwell(key, value, fallback) {
  const n = finiteOrNull(value)
  if (RANGED_DWELL_KEYS.has(key)) return n !== null && n >= RANGED_DWELL_MIN && n <= RANGED_DWELL_MAX ? n : fallback
  return n > 0 ? n : fallback
}

/** The info panel's own lines (rule 52): at most 10, each at most 120 characters. */
export const INFO_LINES_MAX = 10
export const INFO_LINE_MAX_LENGTH = 120

/** One broadcaster line as rule 52 stores it: trimmed, cut to 120 characters, trimmed again;
 *  null for a non-string or a line that is then blank. */
export function normalizeInfoLine(value) {
  if (typeof value !== 'string') return null
  const line = value.trim().slice(0, INFO_LINE_MAX_LENGTH).trim()
  return line || null
}

/** The `info` widget's `lines` (rule 52): a non-array gives []; each entry goes through
 *  `normalizeInfoLine`, blanks and duplicates are dropped, and the first 10 kept lines stay. */
export function normalizeInfoLines(value) {
  const out = []
  if (!Array.isArray(value)) return out
  for (const entry of value) {
    const line = normalizeInfoLine(entry)
    if (line === null || out.includes(line)) continue
    out.push(line)
    if (out.length === INFO_LINES_MAX) break
  }
  return out
}

// Prototype-polluting keys, same set `normalizeConfig` already drops from `widgets` —
// a JSON-parsed profile can carry these as OWN keys.
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** The longest `slides` text field (overlay-config rule 73). */
export const SLIDES_TEXT_MAX_LENGTH = 80

/** One `slides` text field as rule 73 stores it: trimmed, cut to 80 characters, trimmed again;
 *  '' for a non-string. */
export function normalizeSlidesText(value) {
  return typeof value === 'string' ? value.trim().slice(0, SLIDES_TEXT_MAX_LENGTH).trim() : ''
}

/** The Countdown slide's default starting text (overlay-config rule 73, step 6). */
export const DEFAULT_STARTED_TEXT = 'STARTING NOW'

/** The most rounds of the Schedule slide, and its default heading (rule 73, steps 7 and 9). */
export const SCHEDULE_MAX = 24
export const DEFAULT_SCHEDULE_HEADING = 'SCHEDULE'

/** The rounds of the Schedule slide (rule 73, step 7): `{ date, track }` texts; an entry that is
 *  not an object or has no text is dropped, then the first 24 are kept. */
function normalizeSchedule(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((round) => round && typeof round === 'object' && !Array.isArray(round))
    .map((round) => ({ date: normalizeSlidesText(round.date), track: normalizeSlidesText(round.track) }))
    .filter((round) => round.date || round.track)
    .slice(0, SCHEDULE_MAX)
}

/** The number of the next round (rule 73, step 8): a whole number from 1 to `count + 1`, which
 *  means that all rounds are done. A greater whole number gives `count + 1`; anything else gives 1. */
function normalizeScheduleNext(raw, count) {
  const n = finiteOrNull(raw)
  return Number.isInteger(n) && n >= 1 ? Math.min(n, count + 1) : 1
}

/** The most people of the Intro slide, and its default heading (rule 73, steps 10 and 11). */
export const CREW_MAX = 12
export const DEFAULT_CREW_HEADING = 'BROADCAST TEAM'

/** The people of the Intro slide (rule 73, step 10): `{ role, name }` texts; an entry that is not
 *  an object or has no name is dropped, then the first 12 are kept. */
function normalizeCrew(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((person) => person && typeof person === 'object' && !Array.isArray(person))
    .map((person) => ({ role: normalizeSlidesText(person.role), name: normalizeSlidesText(person.name) }))
    .filter((person) => person.name)
    .slice(0, CREW_MAX)
}

/** The profile's `slides` section (overlay-config rule 73): the default for a non-object;
 *  series/round/track through `normalizeSlidesText`, `logo` trimmed; `start` kept only as a real
 *  local `YYYY-MM-DDTHH:MM` (step 5); a blank `startedText` gives the default (step 6); the
 *  Schedule keys as steps 7 to 9 say; the Intro keys as steps 10 and 11 say; every other key kept unchanged (forward compatibility), except the prototype-polluting ones. */
export function normalizeSlides(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const start = typeof src.start === 'string' ? src.start.trim() : ''
  const schedule = normalizeSchedule(src.schedule)
  const out = {
    series: normalizeSlidesText(src.series),
    round: normalizeSlidesText(src.round),
    track: normalizeSlidesText(src.track),
    logo: typeof src.logo === 'string' ? src.logo.trim() : '',
    start: parseStart(start) ? start : '',
    startedText: normalizeSlidesText(src.startedText) || DEFAULT_STARTED_TEXT,
    schedule,
    scheduleNext: normalizeScheduleNext(src.scheduleNext, schedule.length),
    scheduleHeading: normalizeSlidesText(src.scheduleHeading) || DEFAULT_SCHEDULE_HEADING,
    crew: normalizeCrew(src.crew),
    crewHeading: normalizeSlidesText(src.crewHeading) || DEFAULT_CREW_HEADING,
  }
  for (const key of Object.keys(src)) {
    if (!Object.hasOwn(out, key) && !UNSAFE_KEYS.has(key)) out[key] = src[key]
  }
  return out
}

/** A well-formed 6-digit hex color: no shorthand 3-digit form, no alpha channel — the
 *  shape a native `<input type="color">` always emits. */
const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** Normalize `theme.classColors` (rule 32, ADR 0010): a freeform map, class-name key ->
 *  6-digit hex. Keys are trimmed/lowercased the same way `classMeta.js` normalizes
 *  `vehicle_class`; an entry whose key is blank after trimming, whose value is not a
 *  well-formed hex color, or whose key is a prototype-polluting one, is dropped
 *  entirely — not coerced or replaced, so that class simply keeps its default. */
export function normalizeClassColors(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  for (const rawKey of Object.keys(src)) {
    // Normalize BEFORE checking against the unsafe set — a padded or differently-cased
    // variant (" Constructor ", "__PROTO__") must be caught too, not just an exact-cased
    // match on the raw key.
    const key = rawKey.trim().toLowerCase()
    if (!key || UNSAFE_KEYS.has(key)) continue
    const value = src[rawKey]
    if (typeof value !== 'string' || !HEX_COLOR.test(value)) continue
    out[key] = value
  }
  return out
}

/** Normalize `theme.classTags` (overlay-config rule 47): exactly `auto`, `show`, or `hide`;
 *  anything else (other case, padding, another type) is `auto`. */
export function normalizeClassTags(raw) {
  return CLASS_TAGS_VALUES.includes(raw) ? raw : 'auto'
}

/** `theme.nameStyle` (overlay-config rule 42, ADR 0038): exactly `short` or `full`, else the
 *  profile's tower-only `widgets.tower.nameStyle` when that is (a profile saved before the
 *  style was overlay-wide), else `short`. */
export const NAME_STYLES = Object.freeze(['short', 'full'])
export function normalizeNameStyle(raw, towerRaw) {
  if (NAME_STYLES.includes(raw)) return raw
  return NAME_STYLES.includes(towerRaw) ? towerRaw : 'short'
}

/** `theme.preset` (overlay-config rule 58): exactly one of the curated presets, else `modern`.
 *  Exact match, like `classTags`; only the `?theme=` URL knob is case-insensitive. */
export function normalizeThemePreset(raw) {
  return THEME_PRESETS.includes(raw) ? raw : THEME_MODERN
}

/** Split a comma list (`?hide=battle,logos`) into trimmed non-empty tokens. */
function splitList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Normalize an arbitrary (possibly malformed / partial) config into the full
 * contract shape: every widget has a boolean `visible` and finite geometry, with
 * missing pieces filled from the default. Unknown widget keys from a newer profile
 * are preserved (best-effort forward-compat), defaulting hidden.
 */
export function normalizeConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const out = clone(DEFAULT_CONFIG)

  out.configVersion = src.configVersion != null ? String(src.configVersion) : CONFIG_VERSION
  if (src.name != null) out.name = String(src.name)
  if (src.producer && typeof src.producer === 'object') {
    out.producer = { ...out.producer, ...src.producer }
  }
  if (src.logoRotation && typeof src.logoRotation === 'object') {
    out.logoRotation = { ...out.logoRotation, ...src.logoRotation }
  }
  if (src.theme && typeof src.theme === 'object') {
    out.theme = {
      ...out.theme,
      ...src.theme,
      classColors: normalizeClassColors(src.theme.classColors),
      classTags: normalizeClassTags(src.theme.classTags),
      preset: normalizeThemePreset(src.theme.preset),
    }
  }
  const srcTower = src.widgets && typeof src.widgets === 'object' ? src.widgets.tower : null
  out.theme.nameStyle = normalizeNameStyle(
    src.theme && typeof src.theme === 'object' ? src.theme.nameStyle : undefined,
    srcTower && typeof srcTower === 'object' ? srcTower.nameStyle : undefined,
  )
  // Overlay-wide motion opt-out (see lib/motion.js). Defaults false (animate).
  out.reducedMotion = typeof src.reducedMotion === 'boolean' ? src.reducedMotion : false
  out.slides = normalizeSlides(src.slides)

  const canvasSrc = src.canvas && typeof src.canvas === 'object' ? src.canvas : {}
  out.canvas = {
    w: Math.max(MIN_CANVAS, Math.round(num(canvasSrc.w, OVERLAY_CANVAS.w))),
    h: Math.max(MIN_CANVAS, Math.round(num(canvasSrc.h, OVERLAY_CANVAS.h))),
  }

  const widgets = src.widgets && typeof src.widgets === 'object' ? src.widgets : {}
  // Drop prototype-polluting keys: a JSON-parsed profile can carry `__proto__` /
  // `constructor` as OWN keys, and `normalizedWidgets['__proto__'] = …` would go through
  // the prototype setter (reassigning the object's prototype) while `constructor` /
  // `prototype` would leak in as stray widgets. Keep the set to real, safe keys.
  const UNSAFE_WIDGET_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
  const keys = new Set(
    [...Object.keys(out.widgets), ...Object.keys(widgets)].filter((k) => !UNSAFE_WIDGET_KEYS.has(k)),
  )
  const normalizedWidgets = {}
  for (const key of keys) {
    const w = widgets[key] && typeof widgets[key] === 'object' ? widgets[key] : {}
    const d = DEFAULT_CONFIG.widgets[key] || { visible: false, x: 0, y: 0, w: 0, h: 0, z: 0 }
    normalizedWidgets[key] = {
      visible: typeof w.visible === 'boolean' ? w.visible : d.visible,
      x: finiteOrNull(w.x) ?? d.x,
      y: finiteOrNull(w.y) ?? d.y,
      w: finiteOrNull(w.w) ?? d.w,
      h: finiteOrNull(w.h) ?? d.h,
      z: finiteOrNull(w.z) ?? d.z,
      // Opt-in: when true, a widget that supports it (see widgetIdle.js) is removed
      // from the render while it has nothing meaningful to show (e.g. the battle box
      // in clear air). Defaults false, so existing profiles keep showing the idle
      // placeholder.
      hideWhenIdle: typeof w.hideWhenIdle === 'boolean' ? w.hideWhenIdle : d.hideWhenIdle ?? false,
      // Lower-third trigger knobs — normalized onto every widget (like
      // hideWhenIdle), but only the lower-third widgets read them. Applies the
      // per-widget default first, then the shared LOWER_THIRD_DEFAULTS.
      trigger:
        w.trigger === 'dwell' || w.trigger === 'persistent'
          ? w.trigger
          : d.trigger ?? LOWER_THIRD_DEFAULTS.trigger,
      dwellSeconds: normalizeDwell(key, w.dwellSeconds, d.dwellSeconds ?? LOWER_THIRD_DEFAULTS.dwellSeconds),
      showOnConnect:
        typeof w.showOnConnect === 'boolean'
          ? w.showOnConnect
          : d.showOnConnect ?? LOWER_THIRD_DEFAULTS.showOnConnect,
      // #22 qualifying extras — `modes` (session modes it dwells on cuts) and
      // `fireOnClassBest` (the producer-flag class-best flash). Only the qualifying
      // widget reads them; normalized onto every widget for a uniform shape.
      modes: normalizeModes(w.modes, d.modes ?? QUALIFYING_DEFAULTS.modes),
      fireOnClassBest:
        typeof w.fireOnClassBest === 'boolean'
          ? w.fireOnClassBest
          : d.fireOnClassBest ?? QUALIFYING_DEFAULTS.fireOnClassBest,
      // #28 tower class-aware layout — only the standings tower reads it, but it's
      // normalized onto every widget (like the trigger knobs) for a uniform shape.
      // An unknown value falls back to the default so a stale/typo'd profile still
      // renders a valid layout.
      classDisplay:
        w.classDisplay === 'inline' || w.classDisplay === 'grouped'
          ? w.classDisplay
          : d.classDisplay ?? TOWER_DEFAULTS.classDisplay,
      // #26 on-board HUD display unit — only the on-board HUD reads it, but it's
      // normalized onto every widget (like classDisplay) for a uniform shape. An
      // unknown value falls back to the default so a stale/typo'd profile still
      // renders a valid unit.
      // #208 temperature display unit (rule 54) — read by the weather box and the info panel's
      // weather card; normalized onto every widget (like speedUnit) for a uniform shape.
      tempUnit: TEMP_UNITS.includes(w.tempUnit) ? w.tempUnit : d.tempUnit ?? 'c',
      speedUnit:
        w.speedUnit === 'kmh' || w.speedUnit === 'mph'
          ? w.speedUnit
          : d.speedUnit ?? ONBOARD_DEFAULTS.speedUnit,
      // #26 on-board HUD hand-off + identity — only the HUD reads these; normalized
      // onto every widget for a uniform shape (like classDisplay / speedUnit).
      waitForLowerThird:
        typeof w.waitForLowerThird === 'boolean'
          ? w.waitForLowerThird
          : typeof d.waitForLowerThird === 'boolean'
            ? d.waitForLowerThird
            : ONBOARD_DEFAULTS.waitForLowerThird,
      driverInfo: normalizeDriverInfo(
        w.driverInfo,
        d.driverInfo ?? ONBOARD_DEFAULTS.driverInfo,
      ),
      // Richer-tower metric toggles — only the standings tower reads them, but
      // normalized onto every widget (like driverInfo) for a uniform shape.
      towerMetrics: normalizeTowerMetrics(
        w.towerMetrics,
        d.towerMetrics ?? TOWER_METRICS_DEFAULTS,
      ),
      // Tower overflow — pinned-rows + cycling config (ADR 0003). Only the tower
      // reads these; normalized onto every widget for a uniform shape.
      maxRows: normalizeMaxRows(w.maxRows, d.maxRows ?? MAXROWS_DEFAULT),
      cycle: normalizeCycle(w.cycle, d.cycle ?? CYCLE_DEFAULTS),
      // #117 per-widget plate opacity — clamped to [0,1], default 0.82. Read by the
      // plated widgets; applied by the render page as a --bc-plate-alpha CSS var.
      plateAlpha: clamp01(w.plateAlpha, d.plateAlpha ?? 0.82),
      // #204 battle box exit grace — only the battle box reads it.
      idleGraceSeconds: normalizeGraceSeconds(
        w.idleGraceSeconds,
        d.idleGraceSeconds ?? BATTLE_DEFAULTS.idleGraceSeconds,
      ),
      // #188 / #480 per-widget text size in percent — read by /all for the text-rendering widgets.
      textScale: normalizeTextScale(w.textScale),
    }
    // #62 the info panel's own lines (rule 52) — carried by the `info` widget only, unlike
    // every other knob, so no other widget gains a `lines` key.
    if (key === 'info') normalizedWidgets[key].lines = normalizeInfoLines(w.lines)
    // #208 whether the weather card joins the info panel's rotation (rule 57) — the info
    // widget only, like `lines`; a boolean, else off.
    if (key === 'info') normalizedWidgets[key].weatherCard = typeof w.weatherCard === 'boolean' ? w.weatherCard : false
    // #447 whether the battle box hides during a replay (rule 72) — the battle widget only, like
    // `weatherCard`; a boolean, else off.
    if (key === 'battle') {
      normalizedWidgets[key].hideDuringReplay = typeof w.hideDuringReplay === 'boolean' ? w.hideDuringReplay : false
    }
    // #215 / #480 editor bookkeeping (overlay-config.md rule 41b): the widget's 100 geometry
    // while it sits at another text size. Kept only on a text widget away from 100, with every
    // part a valid number (rule 6, stored as a number); never rendered. An older { x, w } origin
    // takes a missing y or h from the widget; a null part is not missing, so it is invalid.
    const origin = w.textScaleOrigin
    const nw = normalizedWidgets[key]
    if (rendersText(key) && nw.textScale !== TEXT_SCALE_MIN && origin && typeof origin === 'object') {
      const x = finiteOrNull(origin.x)
      const oy = origin.y === undefined ? nw.y : finiteOrNull(origin.y)
      const ow = finiteOrNull(origin.w)
      const oh = origin.h === undefined ? nw.h : finiteOrNull(origin.h)
      if (x !== null && oy !== null && ow !== null && oh !== null) {
        nw.textScaleOrigin = { x, y: oy, w: ow, h: oh }
      }
    }
  }
  out.widgets = normalizedWidgets
  return out
}

/** Apply explicit URL-param overrides (highest precedence). Supported today:
 *  `?show=` / `?hide=` comma lists toggle per-widget visibility — a quick OBS knob
 *  to flip a widget without editing the saved profile. */
function applyUrlOverrides(config, params) {
  const out = clone(config)
  const setVisible = (raw, visible) => {
    for (const key of splitList(raw)) {
      // Guard with hasOwnProperty: a crafted key like `__proto__` resolves
      // `out.widgets[key]` to Object.prototype (truthy), so the assignment below would
      // pollute the prototype. Only toggle real, own widget keys.
      if (Object.prototype.hasOwnProperty.call(out.widgets, key)) {
        out.widgets[key].visible = visible
      }
    }
  }
  if (params.has('show')) setVisible(params.get('show'), true)
  if (params.has('hide')) setVisible(params.get('hide'), false)
  return out
}

/** How long one profile candidate may take before it counts as unreachable. Render pages open
 *  the producer feed only once the profile resolves (#354), so a request that hangs instead of
 *  failing must not hold the overlay blank. */
export const PROFILE_FETCH_TIMEOUT_MS = 3000

/** Fetch a named profile, trying server mode (`/api/profiles/<name>`) first and
 *  falling back to static mode (`/config/<name>.json`). Returns the parsed JSON, or
 *  null if neither is reachable/ok within the timeout. */
async function fetchProfile(name, fetchImpl) {
  const candidates = [
    `/api/profiles/${encodeURIComponent(name)}`,
    `/config/${encodeURIComponent(name)}.json`,
  ]
  for (const url of candidates) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    let timer
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller?.abort()
        reject(new Error(`profile request timed out: ${url}`))
      }, PROFILE_FETCH_TIMEOUT_MS)
    })
    try {
      const res = await Promise.race([fetchImpl(url, { signal: controller?.signal }), timeout])
      if (res && res.ok) return await Promise.race([res.json(), timeout])
    } catch {
      // try the next candidate (server not running, offline, timed out, etc.)
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

/**
 * Resolve the overlay config for a render page from `location.search`.
 *
 * Precedence (highest wins): explicit URL params -> fetched profile JSON ->
 * built-in default. `?profile=<name>` selects a saved profile; if it cannot be
 * loaded we warn and keep the default (best-effort, never blank).
 *
 * `strict` is for the live-reload poll (overlay-config rule 22): there a profile that cannot be
 * loaded (network error, non-OK status from both candidates — a deleted profile's 404 included —
 * or unparseable JSON) rejects instead of resolving to the default, so the watcher skips that
 * poll and the page keeps its last good config rather than snapping to the default layout.
 *
 * @param {string} search - a `location.search` string (e.g. `?profile=race`).
 * @param {{ fetchImpl?: typeof fetch, strict?: boolean }} [opts] - injectable fetch for
 *   testing; `strict` rejects when the named profile cannot be loaded.
 * @returns {Promise<object>} the normalized config.
 */
export async function loadConfig(search, { fetchImpl, strict = false } = {}) {
  const params = new URLSearchParams(search || '')
  const doFetch = fetchImpl || (typeof globalThis !== 'undefined' ? globalThis.fetch : undefined)

  let raw = null
  const profileName = params.get('profile')
  if (profileName && profileName.trim()) {
    raw = doFetch ? await fetchProfile(profileName.trim(), doFetch) : null
    if (!raw && strict) {
      throw new Error(`profile "${profileName.trim()}" could not be loaded`)
    }
    if (!raw) {
      console.warn(
        `[battlecast] profile "${profileName.trim()}" could not be loaded; using default layout.`,
      )
    }
  }

  // Normalize first — this fills every widget/field from the default (so a partial
  // profile is completed and `/all` is never blank) — then let explicit URL params
  // override, so ?show=/?hide= win over both the profile and the default.
  const config = normalizeConfig(raw ?? DEFAULT_CONFIG)
  return applyUrlOverrides(config, params)
}

/**
 * The ordered list of widgets to render, sorted by z (ascending = painted first /
 * lowest). Callers filter on `visible` and on whether a component exists yet.
 */
export function resolveWidgets(config) {
  const c = normalizeConfig(config)
  return Object.entries(c.widgets)
    .map(([key, w]) => ({ key, ...w }))
    .sort((a, b) => (a.z ?? 0) - (b.z ?? 0))
}

/**
 * Pick the producer SSE URL for `/all`: an explicit `?src=` wins (trimmed, matching
 * resolveSrc's semantics), else the profile's `producer.src`, else the default. This
 * lets a saved profile carry its producer while `?src=` still overrides per Browser
 * Source.
 */
export function pickProducerSrc(search, config) {
  const explicit = new URLSearchParams(search || '').get('src')
  if (explicit && explicit.trim()) return explicit.trim()
  const fromProfile = config?.producer?.src
  if (fromProfile && String(fromProfile).trim()) return String(fromProfile).trim()
  return DEFAULT_SRC
}

/**
 * Resolve the speed display unit for the standalone `/onboard` route from a `?unit=`
 * query param (`kmh` | `mph`, case-insensitive), defaulting to `kmh`. On `/all` the
 * unit comes from the saved overlay config instead; this is the per-Browser-Source
 * knob for the standalone route, mirroring `?src=` / `?class=`.
 *
 * A URL knob like `pickProducerSrc` and `parseTowerMetricsParam`, not connection logic —
 * it lives here rather than in the SSE client (#158, ADR 0006). `OnBoardHudPage` calls it
 * bare, so the parameter default is load-bearing.
 */
export function resolveSpeedUnit(
  search = typeof window !== 'undefined' ? window.location.search : '',
) {
  const raw = new URLSearchParams(search || '').get('unit')
  return String(raw || '').trim().toLowerCase() === 'mph' ? 'mph' : 'kmh'
}
