/* Per-widget text size (overlay-config.md rule 39a, ADR 0015, ADR 0043).
 *
 * The base type sizes, mirrored from tokens/typography.css (px @ 1920x1080), and the base row
 * heights, mirrored from tokens/spacing.css, so `/all` can redeclare them on a widget's slot at
 * base × scale (type) and base × row factor (rows). A :root token can't be scaled downward from
 * a child with calc() against itself, so the slot redeclares the literal values — the same
 * per-slot technique as the plate opacity. AllView.textScale.test.js reads both token files and
 * fails if these maps drift from them.
 */
export const TYPE_SIZE_TOKENS = Object.freeze({
  '--bc-size-name': 22,
  '--bc-size-name-compact': 17,
  '--bc-size-pos': 22,
  '--bc-size-pos-compact': 16,
  '--bc-size-gap': 16,
  '--bc-size-gap-compact': 13,
  '--bc-size-chip': 11,
  '--bc-size-chip-compact': 9,
  '--bc-size-label': 12,
  '--bc-size-label-compact': 10,
  '--bc-size-carnum': 13,
  '--bc-size-battle-pos': 23,
  '--bc-size-battle-name': 24,
})

/** The row-height tokens of tokens/spacing.css that grow with the text above ×1.3. */
export const ROW_HEIGHT_TOKENS = Object.freeze({
  '--bc-row-standard': 44,
  '--bc-row-compact': 28,
  '--bc-row-grouped': 30,
  '--bc-group-header': 26,
  '--bc-widget-header': 38,
})

const round2 = (x) => Math.round(x * 100) / 100

/** Inline CSS for a widget at `scale` (textScale ÷ 100): every type-size token at base × scale
 *  and, above ×1.3, every row-height token at base × (scale ÷ 1.3). '' at ×1 (no override). */
export function textScaleVars(scale) {
  if (!Number.isFinite(scale) || scale === 1) return ''
  const rowFactor = scale / 1.3
  const tokens = Object.entries(TYPE_SIZE_TOKENS).map(([name, px]) => [name, px * scale])
  if (rowFactor > 1) tokens.push(...Object.entries(ROW_HEIGHT_TOKENS).map(([name, px]) => [name, px * rowFactor]))
  return tokens.map(([name, px]) => `${name}: ${round2(px)}px`).join('; ')
}
