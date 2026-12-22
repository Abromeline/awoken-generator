/** ROOT GROWTH (Nigel, 2026-12-22): his sprig flipbooks are
 * the grass on every face; wind leans them, a passer-by bends
 * them away and they spring back; sprouts wave up along Root
 * Awokin paths (never the Tender's), thicker for a stronger
 * Root; shrub/bramble/thorn/tree grow particle-seeded — Root
 * motes spiral in and the plant rises where they land.
 * Pure reckonings, shared by flat, 3D and Table so no face
 * can disagree. Keeper measures flagged in the build report. */
export const ROOT_WIND_DEG = 7;          // wind lean amplitude
export const ROOT_BEND_DEG = 26;         // passer-by bend at touch
export const ROOT_BEND_RADIUS = 1.6;     // tiles
export const SPROUT_WAVE_MS = 1400;      // sprout rise time
export function windLeanDeg(nowMs: number, phase: number): number {
  return Math.sin(nowMs / 900 + phase) * ROOT_WIND_DEG
    + Math.sin(nowMs / 370 + phase * 2.3) * ROOT_WIND_DEG * 0.35;
}
/** Bend away from a figure at (dx,dy) tiles from the tuft;
 *  springs back as distance grows (falloff is the spring). */
export function bendDeg(dx: number, dy: number): { deg: number; dir: number } {
  const d = Math.hypot(dx, dy);
  if (d >= ROOT_BEND_RADIUS || d === 0) return { deg: 0, dir: 0 };
  const k = 1 - d / ROOT_BEND_RADIUS;
  return { deg: ROOT_BEND_DEG * k * k, dir: Math.atan2(dy, dx) };
}
/** Sprout wave: scale 0→1 with overshoot, delayed by distance
 *  along the Root path so the wave travels like Grass 3. */
export function sproutScale(ageMs: number, pathDist = 0): number {
  const t = (ageMs - pathDist * 260) / SPROUT_WAVE_MS;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.min(1.12, t * t * (3 - 2 * t) + Math.sin(t * Math.PI) * 0.12);
}
/** Thickness from sprig count + Root strength that grew it. */
export function grassThickness(sprigs: number, rootStrength = 0): number {
  return Math.min(1.8, 0.55 + Math.min(60, sprigs) / 60 * 0.75 + Math.min(6, rootStrength) * 0.08);
}
/** Particle-seeded mote i at time t: spirals in to the plant. */
export function seedMote(i: number, t01: number, seed = 0): { x: number; y: number; z: number; a: number } {
  const ang = seed + i * 2.39996 + t01 * 5.2;
  const r = (1 - t01) * 1.5 + 0.12;
  return { x: Math.cos(ang) * r, y: Math.sin(ang) * r, z: Math.sin(t01 * Math.PI) * 1.1 + t01 * 0.8, a: Math.sin(Math.min(1, t01) * Math.PI) };
}
export const GROWTH_KINDS = ["shrub", "bramble", "thorn", "tree"] as const;
export type GrowthKind = typeof GROWTH_KINDS[number];
