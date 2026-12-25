import { describe, it, expect } from 'vitest'
import {
  setWidgetTextScale,
  moveWidget,
  resizeWidget,
  setWidgetField,
  setCanvas,
} from './configEditor.js'
import { normalizeConfig } from './overlayConfig.js'

/* The text size resizes a widget from its 100 geometry and restores it exactly (#215, #480):
 * overlay-config.md rules 41, 41a, 41b, 41c; ADR 0015 amendment, ADR 0043.
 * scale = textScale ÷ 100; row factor = max(1, scale ÷ 1.3). */

const at = (tower, canvas) =>
  normalizeConfig({ ...(canvas ? { canvas } : {}), widgets: { tower: { textScale: 100, ...tower } } })
const tower = (cfg) => cfg.widgets.tower
const pick = (cfg, ...sizes) => sizes.reduce((c, p) => setWidgetTextScale(c, 'tower', p), cfg)
const geom = (cfg) => {
  const { x, y, w, h } = tower(cfg)
  return { x, y, w, h }
}

describe('the default tower through the text sizes (rule 41 example)', () => {
  const start = () => normalizeConfig({})

  it('starts at 400 × 900 at x 24, y 24 on a 1920 × 1080 canvas', () => {
    expect(geom(start())).toEqual({ x: 24, y: 24, w: 400, h: 900 })
  })

  it('is 460 × 900 at 115', () => {
    expect(geom(pick(start(), 115))).toEqual({ x: 24, y: 24, w: 460, h: 900 })
  })

  it('is 520 × 900 at 130', () => {
    expect(geom(pick(start(), 130))).toEqual({ x: 24, y: 24, w: 520, h: 900 })
  })

  it('at 200 calculates 800 × 1385; the clamp makes h 1080 and moves y to 0', () => {
    expect(geom(pick(start(), 200))).toEqual({ x: 24, y: 0, w: 800, h: 1080 })
  })

  it('comes back from 200 to its exact 100 geometry', () => {
    const big = pick(start(), 200)
    expect(tower(big).w, 'the tower never reached 200').toBe(800)
    expect(geom(pick(big, 100))).toEqual({ x: 24, y: 24, w: 400, h: 900 })
  })

  it('stores the new text size as the number it was given', () => {
    expect(tower(pick(start(), 145)).textScale).toBe(145)
  })
})

describe('height grows with the rows only above 130 (rule 41)', () => {
  it.each([105, 115, 130])('at %d, y and h stay as they are while w grows', (size) => {
    expect(geom(pick(at({ y: 300, w: 400, h: 600 }), size))).toEqual({ x: 24, y: 300, w: (400 * size) / 100, h: 600 })
  })

  it('at 135, h is round(600 × 1.35 ÷ 1.3) = 623', () => {
    expect(geom(pick(at({ y: 100, h: 600 }), 135))).toMatchObject({ y: 100, h: 623 })
  })

  it('at 200, h is round(600 × 2 ÷ 1.3) = 923', () => {
    expect(geom(pick(at({ y: 100, h: 600 }), 200))).toMatchObject({ y: 100, h: 923 })
  })

  it('a taller widget the clamp moves up comes back to its exact y', () => {
    const big = pick(at({ y: 400, h: 600 }), 160) // h 738; 400 + 738 > 1080, so y is 342
    expect(geom(big)).toMatchObject({ y: 342, h: 738 })
    expect(geom(pick(big, 100))).toMatchObject({ y: 400, h: 600 })
  })
})

describe('round trip through the text sizes (rule 41)', () => {
  it('a widget against the right edge comes back to its exact x and w', () => {
    const start = at({ x: 1500, w: 380 })
    const big = pick(start, 130)
    // Kept on canvas: 494 wide can't start at 1500 on a 1920 canvas.
    expect(tower(big).w).toBe(494)
    expect(tower(big).x).toBe(1920 - 494)
    const back = pick(big, 100)
    expect(tower(back).x).toBe(1500)
    expect(tower(back).w).toBe(380)
  })

  it('a width capped at the canvas comes back to its exact original width', () => {
    const start = at({ x: 0, y: 0, w: 1000, h: 600 }, { w: 1280, h: 720 })
    const big = pick(start, 130)
    expect(tower(big).w).toBe(1280)
    expect(tower(pick(big, 100)).w).toBe(1000)
  })

  it('a height capped at the canvas comes back to its exact original height', () => {
    const start = at({ x: 0, y: 0, w: 300, h: 600 }, { w: 1280, h: 720 })
    const big = pick(start, 200) // round(600 × 2 ÷ 1.3) = 923, capped at 720
    expect(tower(big).h).toBe(720)
    expect(tower(pick(big, 100)).h).toBe(600)
  })

  it('odd widths do not drift: 23 -> 115 -> 130 -> 100 is 23', () => {
    const big = pick(at({ w: 23 }), 115, 130)
    expect(tower(big).textScale, 'the tower never left 100').toBe(130)
    expect(tower(pick(big, 100)).w).toBe(23)
  })

  it('odd heights do not drift: 23 -> 135 -> 200 -> 100 is 23', () => {
    const big = pick(at({ h: 23 }), 135, 200)
    expect(tower(big).textScale, 'the tower never left 100').toBe(200)
    expect(tower(pick(big, 100)).h).toBe(23)
  })

  it('every width is computed from the origin, not the previous size', () => {
    // 23 × 1.3 = 29.9 -> 30. Chained from 115 (26) it would be round(26 × 1.3 / 1.15) = 29.
    expect(tower(pick(at({ w: 23 }), 115, 130)).w).toBe(30)
  })

  it('every height is computed from the origin, not the previous size', () => {
    // 23 × 2 / 1.3 = 35.38 -> 35. Chained from 135 (24) it would be round(24 × 2 / 1.35) = 36.
    expect(tower(pick(at({ h: 23 }), 135, 200)).h).toBe(35)
  })

  it('records the origin { x, y, w, h } when leaving 100 and removes it on return', () => {
    const big = pick(at({ x: 24, y: 40, w: 380, h: 600 }), 115)
    expect(tower(big).textScaleOrigin).toEqual({ x: 24, y: 40, w: 380, h: 600 })
    expect(tower(pick(big, 200)).textScaleOrigin).toEqual({ x: 24, y: 40, w: 380, h: 600 })
    expect(tower(pick(big, 100)).textScaleOrigin ?? null).toBeNull()
  })
})

describe('editing geometry away from 100 moves the origin (rule 41a)', () => {
  it('dragging at 130: 100 lands at the new x', () => {
    const moved = moveWidget(pick(at({ x: 24, w: 380 }), 130), 'tower', 200, 24)
    expect(tower(moved).textScaleOrigin).toMatchObject({ x: 200, w: 380 })
    const back = pick(moved, 100)
    expect(tower(back).x).toBe(200)
    expect(tower(back).w).toBe(380)
  })

  it('dragging down at 200: 100 lands at the new y', () => {
    const big = pick(at({ x: 24, y: 24, w: 400, h: 500 }), 200) // h 769
    const moved = moveWidget(big, 'tower', 24, 200)
    expect(tower(moved).textScaleOrigin).toMatchObject({ y: 200 })
    expect(tower(pick(moved, 100)).y).toBe(200)
  })

  it('resizing at 130: 100 is the new width ÷ 1.3', () => {
    const resized = resizeWidget(pick(at({ x: 24, w: 380 }), 130), 'tower', 520, 600)
    expect(tower(resized).textScaleOrigin).toMatchObject({ w: 400 })
    expect(tower(pick(resized, 100)).w).toBe(400)
  })

  it('resizing at 130: the row factor is 1, so 100 keeps the new height as it is', () => {
    const resized = resizeWidget(pick(at({ x: 24, w: 380 }), 130), 'tower', 520, 600)
    expect(tower(resized).textScaleOrigin).toMatchObject({ h: 600 })
    expect(tower(pick(resized, 100)).h).toBe(600)
  })

  it('resizing at 200: the origin is w ÷ 2 and h ÷ (2 ÷ 1.3)', () => {
    const big = pick(at({ x: 24, y: 0, w: 400, h: 500 }), 200) // 800 × 769
    const resized = resizeWidget(big, 'tower', 900, 1000)
    expect(tower(resized).textScaleOrigin).toMatchObject({ w: 450, h: 650 })
    expect(geom(pick(resized, 100))).toMatchObject({ w: 450, h: 650 })
  })

  it('typing a width at 115: 100 is that width ÷ 1.15', () => {
    const typed = setWidgetField(pick(at({ x: 24, w: 380 }), 115), 'tower', 'w', 460)
    expect(tower(pick(typed, 100)).w).toBe(400)
  })

  it('typing an x at 115: 100 keeps it', () => {
    const typed = setWidgetField(pick(at({ x: 24, w: 380 }), 115), 'tower', 'x', 90)
    expect(tower(typed).textScaleOrigin).toMatchObject({ x: 90, w: 380 })
    expect(tower(pick(typed, 100)).x).toBe(90)
  })

  it('typing a y at 200: 100 keeps it', () => {
    const typed = setWidgetField(pick(at({ x: 24, y: 24, w: 400, h: 500 }), 200), 'tower', 'y', 100)
    expect(tower(typed).textScaleOrigin).toMatchObject({ y: 100 })
    expect(tower(pick(typed, 100)).y).toBe(100)
  })

  it('typing an h at 200: 100 is that height ÷ (2 ÷ 1.3)', () => {
    const typed = setWidgetField(pick(at({ x: 24, y: 0, w: 400, h: 500 }), 200), 'tower', 'h', 1000)
    expect(tower(typed).textScaleOrigin).toMatchObject({ h: 650 })
    expect(tower(pick(typed, 100)).h).toBe(650)
  })

  it('a canvas change that clamps the widget does not rewrite the origin', () => {
    const big = pick(at({ x: 1500, y: 24, w: 380, h: 900 }), 130)
    const shrunk = setCanvas(big, { w: 1280, h: 720 })
    expect(tower(shrunk).textScaleOrigin).toEqual({ x: 1500, y: 24, w: 380, h: 900 })
  })
})

describe('the origin is saved but never rendered (rule 41b)', () => {
  it('survives a save + reload, so the round trip still lands exactly', () => {
    const big = pick(at({ x: 1500, y: 300, w: 380, h: 600 }), 200)
    const reloaded = normalizeConfig(JSON.parse(JSON.stringify(big)))
    expect(tower(reloaded).textScaleOrigin).toEqual({ x: 1500, y: 300, w: 380, h: 600 })
    expect(geom(pick(reloaded, 100))).toEqual({ x: 1500, y: 300, w: 380, h: 600 })
  })

  it.each([
    ['on a widget at 100', { textScale: 100, textScaleOrigin: { x: 1, y: 2, w: 100, h: 200 } }],
    ['on a widget at the older normal', { textScale: 'normal', textScaleOrigin: { x: 1, y: 2, w: 100, h: 200 } }],
    ['with a non-numeric x', { textScale: 115, textScaleOrigin: { x: 'abc', y: 2, w: 100, h: 200 } }],
    ['without w', { textScale: 115, textScaleOrigin: { x: 1, y: 2, h: 200 } }],
    ['without x', { textScale: 115, textScaleOrigin: { y: 2, w: 100, h: 200 } }],
    ['with a non-numeric y', { textScale: 115, textScaleOrigin: { x: 1, y: 'abc', w: 100, h: 200 } }],
    ['with a blank y', { textScale: 115, textScaleOrigin: { x: 1, y: '', w: 100, h: 200 } }],
    ['with a boolean h', { textScale: 115, textScaleOrigin: { x: 1, y: 2, w: 100, h: true } }],
    ['with an h that has a unit', { textScale: 115, textScaleOrigin: { x: 1, y: 2, w: 100, h: '200px' } }],
    ['with a null y (null is not missing)', { textScale: 115, textScaleOrigin: { x: 1, y: null, w: 100, h: 200 } }],
    ['with a null h (null is not missing)', { textScale: 115, textScaleOrigin: { x: 1, y: 2, w: 100, h: null } }],
    ['that is not an object', { textScale: 115, textScaleOrigin: 7 }],
  ])('normalization drops an origin %s', (_label, w) => {
    expect(normalizeConfig({ widgets: { tower: w } }).widgets.tower.textScaleOrigin ?? null).toBeNull()
    // Control: away from 100, the same widget keeps a valid origin, so the drop above is the
    // invalid part's doing (not a widget that keeps no origin at all).
    const valid = { x: 1, y: 2, w: 100, h: 200 }
    const control = { ...w, textScale: 115, textScaleOrigin: valid }
    expect(normalizeConfig({ widgets: { tower: control } }).widgets.tower.textScaleOrigin).toEqual(valid)
  })

  it('a hand-set w and h render as stored, whatever the origin says', () => {
    const cfg = normalizeConfig({
      widgets: { tower: { textScale: 200, w: 600, h: 500, textScaleOrigin: { x: 24, y: 24, w: 380, h: 900 } } },
    })
    expect(cfg.widgets.tower.w).toBe(600)
    expect(cfg.widgets.tower.h).toBe(500)
  })

  it('keeps only x, y, w and h: extra parts are not carried along', () => {
    const cfg = normalizeConfig({
      widgets: { tower: { textScale: 115, textScaleOrigin: { x: 24, y: 5, w: 380, h: 9, z: 3, extra: 'no' } } },
    })
    expect(cfg.widgets.tower.textScaleOrigin).toEqual({ x: 24, y: 5, w: 380, h: 9 })
  })
})

describe('an older { x, w } origin takes y and h from the widget (rule 41b, ADR 0043)', () => {
  const originOf = (widget) => normalizeConfig({ widgets: { tower: widget } }).widgets.tower.textScaleOrigin ?? null

  it("turns { x: '1500', w: ' 380 ' } on a widget at y 40, h 600 into { x: 1500, y: 40, w: 380, h: 600 }", () => {
    expect(originOf({ textScale: 130, y: 40, h: 600, textScaleOrigin: { x: '1500', w: ' 380 ' } })).toEqual({
      x: 1500,
      y: 40,
      w: 380,
      h: 600,
    })
  })

  it('an older profile at larger keeps its origin, now with y and h', () => {
    expect(originOf({ textScale: 'larger', y: 40, h: 600, textScaleOrigin: { x: 24, w: 380 } })).toEqual({
      x: 24,
      y: 40,
      w: 380,
      h: 600,
    })
  })

  it('fills only the missing part: a present h is kept, a missing y comes from the widget', () => {
    expect(originOf({ textScale: 115, y: 40, h: 600, textScaleOrigin: { x: 24, w: 380, h: 700 } })).toEqual({
      x: 24,
      y: 40,
      w: 380,
      h: 700,
    })
  })

  it('a filled origin restores the widget y and h on the return to 100', () => {
    const loaded = normalizeConfig({
      widgets: { tower: { textScale: 'larger', x: 1426, y: 40, w: 494, h: 600, textScaleOrigin: { x: 1500, w: 380 } } },
    })
    expect(geom(setWidgetTextScale(loaded, 'tower', 100))).toEqual({ x: 1500, y: 40, w: 380, h: 600 })
  })
})

describe('a widget away from 100 with no origin gets one from its stored geometry first (rule 41)', () => {
  // A hand-edited profile: at 200 with no textScaleOrigin. The origin is x, y, w ÷ 2 and
  // h ÷ (2 ÷ 1.3), rounded: { 100, 50, 400, 600 } (923 × 1.3 ÷ 2 = 599.95).
  const handSet = () =>
    normalizeConfig({ widgets: { tower: { textScale: 200, x: 100, y: 50, w: 800, h: 923 } } })

  it('starts with no origin', () => {
    expect(tower(handSet()).textScaleOrigin ?? null).toBeNull()
  })

  it('a return to 100 lands at w ÷ scale and h ÷ row factor', () => {
    expect(geom(pick(handSet(), 100))).toEqual({ x: 100, y: 50, w: 400, h: 600 })
  })

  it('a change to 130 is calculated from that origin: 520 × 600', () => {
    const c = pick(handSet(), 130)
    expect(geom(c)).toEqual({ x: 100, y: 50, w: 520, h: 600 })
    expect(tower(c).textScaleOrigin).toEqual({ x: 100, y: 50, w: 400, h: 600 })
  })

  it('a typed x and h first, then 100: x as typed, h ÷ row factor', () => {
    const typed = setWidgetField(setWidgetField(handSet(), 'tower', 'x', 300), 'tower', 'h', 1000)
    expect(geom(pick(typed, 100))).toEqual({ x: 300, y: 50, w: 400, h: 650 })
  })
})

describe('the origin takes the stored value after the clamp, only when the stored value changes (rule 41a)', () => {
  it('a move down that the clamp pins at the canvas bottom leaves the origin y as it was', () => {
    const big = pick(normalizeConfig({}), 200) // the default tower: 800 × 1080 at y 0; origin y 24
    expect(tower(big).y).toBe(0)
    const moved = moveWidget(big, 'tower', 24, 50) // asked y 50; the clamp keeps it at 0
    expect(tower(moved).y).toBe(0)
    expect(tower(moved).textScaleOrigin).toMatchObject({ x: 24, y: 24 })
    expect(tower(pick(moved, 100)).y).toBe(24)
  })

  it('a move past the bottom stores the clamped y in the origin, not the asked y', () => {
    const big = pick(at({ x: 24, y: 0, w: 400, h: 500 }), 200) // 800 × 769
    const moved = moveWidget(big, 'tower', 24, 400) // clamped to 1080 - 769 = 311
    expect(tower(moved).y).toBe(311)
    expect(tower(moved).textScaleOrigin).toMatchObject({ y: 311 })
  })

  it('a move right that the clamp pins at the canvas edge leaves the origin x as it was', () => {
    const big = pick(at({ x: 1500, y: 24, w: 380, h: 900 }), 130) // x clamped to 1426, origin x 1500
    const moved = moveWidget(big, 'tower', 1500, 24) // asked x 1500; the clamp keeps it at 1426
    expect(tower(moved).x).toBe(1426)
    expect(tower(moved).textScaleOrigin).toMatchObject({ x: 1500, y: 24 })
    expect(tower(pick(moved, 100)).x).toBe(1500)
  })

  it('a move past the right edge stores the clamped x in the origin, not the asked x', () => {
    const big = pick(at({ x: 1000, y: 24, w: 380, h: 900 }), 130) // 494 wide at x 1000
    const moved = moveWidget(big, 'tower', 1600, 24) // clamped to 1920 - 494 = 1426
    expect(tower(moved).textScaleOrigin).toMatchObject({ x: 1426 })
  })
})

describe('the origin lives only on a widget that renders text (rule 41b, #224)', () => {
  const FULL = { x: 100, y: 50, w: 300, h: 200 }
  const originOn = (key, origin = FULL) =>
    normalizeConfig({ widgets: { [key]: { textScale: 115, textScaleOrigin: origin } } }).widgets[key]
      .textScaleOrigin ?? null

  it('drops a hand-authored origin on logos, which renders no text', () => {
    expect(originOn('logos')).toBeNull()
    expect(originOn('tower'), 'control: the tower keeps the same origin').toEqual(FULL)
  })

  it('drops it on logos even at 130 with string parts that would otherwise be coerced', () => {
    const cfg = normalizeConfig({
      widgets: { logos: { textScale: 130, textScaleOrigin: { x: '100', y: '50', w: '300', h: '200' } } },
    })
    expect(cfg.widgets.logos.textScaleOrigin ?? null).toBeNull()
    // textScale itself is still normalized onto logos (rule 40 withholds only the control).
    expect(cfg.widgets.logos.textScale).toBe(130)
  })

  it('drops it on a widget key normalization does not know', () => {
    expect(originOn('futureWidget')).toBeNull()
    expect(originOn('tower'), 'control: the tower keeps the same origin').toEqual(FULL)
  })

  it.each(['tower', 'battle', 'driver', 'qualifying', 'racecontrol', 'onboard', 'updates', 'info', 'weather', 'replay'])(
    'keeps it on %s, which renders text',
    (key) => {
      expect(originOn(key)).toEqual(FULL)
    },
  )
})

describe('numeric-string origin parts are coerced like widget geometry (rule 41b, #224)', () => {
  const origin = (o) =>
    normalizeConfig({ widgets: { tower: { textScale: 115, textScaleOrigin: o } } }).widgets.tower
      .textScaleOrigin ?? null

  it("turns string parts { x: '1500', y: '40', w: '380', h: '600' } into numbers", () => {
    const o = origin({ x: '1500', y: '40', w: '380', h: '600' })
    expect(o).toEqual({ x: 1500, y: 40, w: 380, h: 600 })
    for (const part of ['x', 'y', 'w', 'h']) expect(typeof o[part], part).toBe('number')
  })

  it('coerces a string part next to number parts', () => {
    expect(origin({ x: 24, y: ' 40 ', w: '380', h: 600 })).toEqual({ x: 24, y: 40, w: 380, h: 600 })
  })

  it.each([
    [' 1500 ', 1500],
    ['1500.5', 1500.5],
    ['-12', -12],
    ['1e3', 1000],
    ['0x10', 16],
  ])('reads %j as %d, the same number a widget x of that string becomes', (s, n) => {
    expect(origin({ x: s, y: 10, w: 380, h: 200 })).toEqual({ x: n, y: 10, w: 380, h: 200 })
    // Same conversion as the widget's own geometry (rule 6).
    expect(normalizeConfig({ widgets: { tower: { x: s } } }).widgets.tower.x).toBe(n)
  })

  it('survives a reload: a profile saved with string parts round-trips back to 100 exactly', () => {
    const loaded = normalizeConfig({
      widgets: {
        tower: {
          textScale: 130,
          x: 1426,
          y: 24,
          w: 494,
          h: 900,
          textScaleOrigin: { x: '1300', y: '60', w: '520', h: '700' },
        },
      },
    })
    expect(geom(setWidgetTextScale(loaded, 'tower', 100))).toEqual({ x: 1300, y: 60, w: 520, h: 700 })
  })

  it.each([
    ['an empty string', { x: '', w: 380 }],
    ['a whitespace-only string', { x: 24, w: '   ' }],
    ['a word', { x: 'abc', w: 380 }],
    ['a number followed by junk', { x: ' 12abc', w: 380 }],
    ['a unit suffix', { x: 24, w: '380px' }],
    ["'Infinity'", { x: 'Infinity', w: 380 }],
    ['null', { x: null, w: 380 }],
    ['a boolean', { x: true, w: 380 }],
    ['an array, though Number([1500]) is 1500', { x: [1500], w: 380 }],
    ['an object', { x: 24, w: {} }],
    ['one good string and one bad', { x: '1500', w: 'abc' }],
    ['a word in y', { x: 24, y: 'top', w: 380, h: 200 }],
    ['an array in h', { x: 24, y: 10, w: 380, h: [200] }],
  ])('drops the whole origin when a part is %s', (_label, o) => {
    expect(origin(o)).toBeNull()
    // Control: the same widget keeps a valid origin.
    expect(origin({ x: 24, y: 10, w: 380, h: 200 })).toEqual({ x: 24, y: 10, w: 380, h: 200 })
  })
})

describe('only the part of the geometry the broadcaster changed moves the origin (rule 41a, #221 review)', () => {
  // The /config drag handler calls moveWidget/resizeWidget on every pointermove, so these
  // must not rewrite the origin from geometry the clamp produced.
  const edgeAt130 = () => pick(at({ x: 1500, y: 24, w: 380, h: 900 }), 130) // x clamped to 1426

  it('a vertical-only drag keeps the origin x: 100 still lands at x 1500', () => {
    const dragged = moveWidget(edgeAt130(), 'tower', 1426, 100)
    expect(tower(dragged).textScaleOrigin).toEqual({ x: 1500, y: 100, w: 380, h: 900 })
    expect(tower(pick(dragged, 100)).x).toBe(1500)
  })

  it('a horizontal-only drag keeps the origin y the clamp moved away from', () => {
    const big = pick(at({ x: 24, y: 400, w: 400, h: 600 }), 160) // h 738, y clamped to 342
    expect(tower(big).y).toBe(342)
    const dragged = moveWidget(big, 'tower', 100, 342)
    expect(tower(dragged).textScaleOrigin).toEqual({ x: 100, y: 400, w: 400, h: 600 })
    expect(tower(pick(dragged, 100)).y).toBe(400)
  })

  it('a zero-pixel move keeps the origin', () => {
    const big = edgeAt130()
    const jitter = moveWidget(big, 'tower', tower(big).x, tower(big).y)
    expect(tower(jitter).textScaleOrigin).toEqual({ x: 1500, y: 24, w: 380, h: 900 })
  })

  it('a height-only resize keeps the origin width', () => {
    const capped = pick(at({ x: 0, y: 0, w: 1000, h: 400 }, { w: 1280, h: 720 }), 130) // w capped at 1280
    const taller = resizeWidget(capped, 'tower', 1280, 500)
    expect(tower(pick(taller, 100)).w).toBe(1000)
  })

  it('a width-only resize keeps the origin height', () => {
    const capped = pick(at({ x: 24, y: 0, w: 400, h: 900 }), 200) // h 1385, capped at 1080
    expect(tower(capped).h).toBe(1080)
    const wider = resizeWidget(capped, 'tower', 700, 1080)
    expect(tower(wider).textScaleOrigin).toMatchObject({ w: 350, h: 900 })
    expect(tower(pick(wider, 100)).h).toBe(900)
  })

  it('typing a w the clamp answers by moving x leaves the origin x alone', () => {
    const big = pick(at({ x: 24, w: 380 }), 115) // x 24, w 437
    const typed = setWidgetField(big, 'tower', 'w', 1900) // clamp moves x to 20
    expect(tower(typed).textScaleOrigin).toMatchObject({ x: 24 })
  })

  it('typing an h the clamp answers by moving y leaves the origin y alone', () => {
    const big = pick(at({ x: 24, y: 100, w: 400, h: 600 }), 200) // h 923, y 100
    const typed = setWidgetField(big, 'tower', 'h', 1040) // clamp moves y to 40
    expect(tower(typed).y).toBe(40)
    expect(tower(typed).textScaleOrigin).toMatchObject({ y: 100, h: 676 }) // round(1040 × 1.3 ÷ 2)
  })
})

describe('`from` is the widget where a preview drag began (rule 41c)', () => {
  // The /config drag handler passes the drag-start widget as `from` on every pointer step, so
  // each step is compared with the start, not with the previous step.
  const edgeAt130 = () => pick(at({ x: 1500, y: 24, w: 380, h: 900 }), 130) // x 1426, origin x 1500

  it('moveWidget: away and back to the start x keeps the start origin', () => {
    const start = edgeAt130()
    const from = tower(start)
    const away = moveWidget(start, 'tower', 1400, from.y, from)
    expect(tower(away).textScaleOrigin).toEqual({ x: 1400, y: 24, w: 380, h: 900 })
    const back = moveWidget(away, 'tower', 1426, from.y, from)
    expect(tower(back).textScaleOrigin).toEqual({ x: 1500, y: 24, w: 380, h: 900 })
    // Without `from` the same step compares with the previous one and moves the origin.
    expect(tower(moveWidget(away, 'tower', 1426, from.y)).textScaleOrigin).toEqual({ x: 1426, y: 24, w: 380, h: 900 })
  })

  it('resizeWidget: narrower and back to the start w keeps the start origin width', () => {
    const start = pick(at({ x: 0, y: 24, w: 1600, h: 900 }), 130) // 2080, capped at 1920; origin w 1600
    const from = tower(start)
    expect(from.w).toBe(1920)
    const narrower = resizeWidget(start, 'tower', 1900, from.h, from)
    expect(tower(narrower).textScaleOrigin).toMatchObject({ w: Math.round(1900 / 1.3) })
    const back = resizeWidget(narrower, 'tower', 1920, from.h, from)
    expect(tower(back).textScaleOrigin).toEqual({ x: 0, y: 24, w: 1600, h: 900 })
    expect(tower(resizeWidget(narrower, 'tower', 1920, from.h)).textScaleOrigin).toMatchObject({ w: Math.round(1920 / 1.3) })
  })

  it('resizeWidget: shorter and back to the start h keeps the start origin height', () => {
    const start = pick(at({ x: 24, y: 0, w: 400, h: 500 }), 200) // 800 × 769; origin h 500
    const from = tower(start)
    expect(from.h).toBe(769)
    const shorter = resizeWidget(start, 'tower', from.w, 700, from)
    expect(tower(shorter).textScaleOrigin).toMatchObject({ h: 455 }) // round(700 × 1.3 ÷ 2)
    const back = resizeWidget(shorter, 'tower', from.w, 769, from)
    expect(tower(back).textScaleOrigin).toEqual({ x: 24, y: 0, w: 400, h: 500 })
  })
})
