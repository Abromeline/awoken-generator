/* FINE TERRAIN HEIGHTS (Nigel, 2026-12-26): water allows
 * more height detail than land — smoother hills, rolling
 * plains. Land columns gain surfaceEighths 0..7 atop their
 * whole real bricks, matching water's level/8. Surface =
 * offset + eighths/8 everywhere. Bricks stay whole entities:
 * dig/place moves offset by one, eighths ride as the skin.
 * 8 eighths = 1 brick; bending/mining transfer eighths
 * between columns, volume conserved, crossing 8 shifts the
 * column's real brick entities one level. Hex orientation
 * untouched: corners 30+60k, radius S/sqrt3, full edges —
 * only the prism top height changes. Keeper measures:
 * wall +4 eighths/cast, wave crest +3, mine shave 2/pass,
 * soft slope 4 eighths, slump 1 eighth/min over-steep. */
export const EIGHTHS_PER_BRICK = 8;
export const WALL_EIGHTHS_PER_CAST = 4;
export const WAVE_CREST_EIGHTHS = 3;
export const MINE_SHAVE_EIGHTHS = 2;
export const SOFT_SLOPE_EIGHTHS = 4;
export const clampEighths = (v: unknown): number =>
  Math.max(0, Math.min(7, Math.floor(Number(v) || 0)));
/** Total surface in eighths relative to the tile crown. */
export const surfaceEighthsTotal = (offset: number, eighths: number): number =>
  Math.round(offset) * EIGHTHS_PER_BRICK + clampEighths(eighths);
export const surfaceHeight = (offset: number, eighths: number): number =>
  surfaceEighthsTotal(offset, eighths) / EIGHTHS_PER_BRICK;
/** Apply a delta in eighths, normalising offset/eighths.
 *  Returns whole brick levels crossed (shift entities). */
export function applyEighthsDelta(offset: number, eighths: number, delta: number):
    { offset: number; eighths: number; brickLevels: number } {
  const total = surfaceEighthsTotal(offset, eighths) + Math.round(delta);
  const nextOffset = Math.floor(total / EIGHTHS_PER_BRICK);
  return { offset: nextOffset, eighths: total - nextOffset * EIGHTHS_PER_BRICK,
    brickLevels: nextOffset - Math.round(offset) };
}
/** Wave profile along its travel direction, per lane:
 *  trough behind pays for the crest ahead. Net zero. */
export const WAVE_PROFILE: readonly (readonly [number, number])[] =
  [[-3, -2], [-2, -3], [-1, 1], [0, WAVE_CREST_EIGHTHS], [1, 1]];
