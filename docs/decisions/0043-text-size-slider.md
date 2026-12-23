# Decision: a text size slider from 100% to 200%, with rows that grow above 130%

**Issues:** #480 (follow-up to #186 and #188) · **Milestone:** 0.18.0
**Status:** Accepted · **Date:** 2026-12-23

The per-widget text size changes from three presets to a slider, and the slider goes higher.

## Context

ADR 0015 gave each widget three text sizes: `normal` ×1.00, `large` ×1.15 and `larger` ×1.30.
A broadcaster reported that at `larger` the driver names are only "just large enough", and the
times, gaps, session and labels are still too small to read. They asked for today's biggest name
size to become the smallest size, with bigger sizes above it. That is about ×1.7 for the top size.

The tower row is a fixed 44px (`--bc-row-standard`). At ×2.00 the name is 44px and does not fit
the row.

Measured in headless Chromium for this decision (`/all`, mock race, 14 tower rows, the tower
`w` scaled with the text as rule 41 does):

| scale | rows 44px | rows × max(1, scale ÷ 1.3) |
|---|---|---|
| ×1.30 | all text fits | the same (factor 1) |
| ×1.50 | all text fits | rows 50.8px, all text fits |
| ×1.75 | not measured | rows 59.2px, all text fits |
| ×2.00 | the text of all 14 rows is taller than the row | rows 67.7px, all text fits |

"All text fits" means no tower cell is cut off or taller than its row, other than the one cell
that is already cut off at ×1.00.

We also measured larger secondary text (labels 12→14px, chips 11→12px and 9→11px) at ×1.00.
The default 400px tower then had 75px for names, not 86px.

## Decision

1. **A slider from 100% to 200%, in steps of 5%**, stored as a whole number (`textScale: 130`).
   One step is fine enough for a broadcaster to match a screen, and the range reaches the size
   the reporter asked for with space above it.
2. **The three old presets become numbers on load**: `normal` 100, `large` 115, `larger` 130.
   Saved profiles show the same text size as before.
3. **Row heights grow only above 130%**, by the scale ÷ 1.3. Up to 130% the rows already fit
   the text (ADR 0015). Thus every profile saved with the old presets renders exactly as before,
   and no saved geometry needs a change.
4. **The editor grows `h` with the rows**, from the origin, as it already grows `w`. The origin
   now records `x`, `y`, `w` and `h`. Up to 130% the row factor is 1, so `h` does not change, and
   an old `{ x, w }` origin takes `y` and `h` from the widget.
5. **The ratio between names and secondary text does not change.** The slider makes all text of
   a widget bigger. At 200% the labels are 24px, bigger than today's 22px names.

## Alternatives rejected

- **Keep the presets and add bigger ones** (for example `largest`). A slider costs no more to
  build, and it lets a broadcaster choose the exact size for their screen.
- **Make secondary text bigger relative to names at every size.** At 100% it took 11px of name
  room on the default tower. With the slider, a broadcaster who wants bigger labels moves the
  slider. Names grow too, and the widget gets wider to fit them.
- **Rows that grow with the text from 100%.** Profiles saved at `large` or `larger` would show
  taller rows, thus fewer tower rows in the same `h`, with no change by the broadcaster.
- **Rows that stay 44px, and a slider that stops at 150%.** The text fits, but 150% is less
  than the reporter asked for.
- **A row height that the renderer calculates from `h`.** The slot geometry is the
  broadcaster's (ADR 0015). The editor shows each change of `w` and `h` in the preview.

## Consequences

- At 200% the default tower calculates as 800 × 1385, and the keep-on-canvas clamp makes it
  1080 tall at `y` 0. The tower then shows fewer rows than at 100%. The overflow rules
  (ADR 0003) decide which rows show.
- A widget with a fixed height in its own CSS, not from a row-height token, must still fit its
  text at 200% (rule 39b). The implementation checks each widget in a browser.
- The tower calculates its row budget from the row heights. It must measure them again when
  `textScale` changes (`tower-overflow.md` rule 2a). The mock race has 14 cars, and 14 rows fit
  at 200%, so the measurement above did not show this. The browser check for the
  implementation uses a field bigger than the budget, and also a live change of the slider.
- `textScale` is now a number. A profile saved by this version and loaded by an older version
  shows that widget at `normal`, because older normalization accepts only the three strings.
