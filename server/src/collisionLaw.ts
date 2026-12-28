/* COLLISION LAW (Nigel's photo, 2026-12-24: an entity
 * standing inside the bastion slab). One reckoning for
 * every body on every face: obstacles are discs in the
 * WORLD metric (territory units — one tile-centre step
 * is 1, the axial basis at 60 degrees), and a body is a
 * disc of its own core radius, never a point. The old
 * pillar reckoning measured hypot(dq, dr) — a metric
 * that stretches by direction — and gave the body no
 * radius at all, so a mauler's centre could stand
 * "clear" while its body stood inside the trunk; and
 * the bastion BUILDING was never in the registry at
 * all, only grown seeds and watchtowers.
 *
 * This file is duplicated client/src/collisionLaw.ts
 * (the buildGeometry pattern); scripts/pillar-audit.mjs
 * fails the push if the two copies drift. */

export interface CollisionObstacle {
  q: number; r: number;
  /** Disc radius in territory units (world metric). */
  radius: number;
  kind: string;
  /** World z of the obstacle's foot and crown, when the
   *  caller knows them: a body travelling wholly below
   *  the foot (under the island) or above the crown
   *  does not collide. Absent = collides at every z. */
  baseZ?: number; topZ?: number;
}
export interface AxialPoint { q: number; r: number }

/** Obstacle radii, measured from the drawn bodies:
 *  the bastion form's ring-2 columns reach 1.89 world
 *  units from its heart (0.234 territory units at the
 *  8.05 spacing); 0.26 stands the disc just proud of
 *  the slab. Beacon-stage seeds wear the same form.
 *  Tower/sapling keep their flat-face measures. */
export const OBSTACLE_RADIUS_TOWER = 0.20;
export const OBSTACLE_RADIUS_SAPLING = 0.18;
export const OBSTACLE_RADIUS_BEACON = 0.26;
export const OBSTACLE_RADIUS_BASTION = 0.26;

/** Body core radii in territory units: the part of the
 *  figure that must never stand inside a solid. Legs,
 *  sprite margins and weapon orbits may overlap a
 *  face; the core may not. Keeper measures. */
export const BODY_RADIUS_TENDER = 0.13 / 3; // Scale B: figures 1/3
export const BODY_RADIUS_AWOKIN = 0.14 / 3;
export const BODY_RADIUS_ENEMY: Record<string, [number, number, number]> = {
  walker: [0.0433, 0.0567, 0.0767],
  mauler: [0.05, 0.0633, 0.0867],
  worm: [0.04, 0.0533, 0.0733],
  moth: [0.0367, 0.0467, 0.06],
  fray: [0.0333, 0.0433, 0.0567],
  creeper: [0.04, 0.0533, 0.07],
  ghost: [0.0, 0.0, 0.0],
  dougie: [0.0, 0.0, 0.0],
};
export function enemyBodyRadius(species: string | null | undefined, sizeClass?: number | null): number {
  const row = BODY_RADIUS_ENEMY[species ?? ""];
  if (!row) return 0.14 / 3;
  const size = Math.min(2, Math.max(0, Math.floor(sizeClass ?? 0)));
  return row[size];
}
/** Species that never collide with standing solids:
 *  the ghost is incorporeal, Dougie flies over the
 *  columns (his hover stands above every trunk but
 *  the spire, and his road is the sky's). */
export function speciesIgnoresSolids(species: string | null | undefined): boolean {
  return species === "ghost" || species === "dougie";
}

const SQRT3_2 = Math.sqrt(3) / 2;
export function axialToWorldNorm(p: AxialPoint): { x: number; y: number } {
  return { x: p.q + p.r / 2, y: SQRT3_2 * p.r };
}
export function worldNormToAxial(x: number, y: number): AxialPoint {
  const r = y / SQRT3_2;
  return { q: x - r / 2, r };
}
export function worldNormDist(a: AxialPoint, b: AxialPoint): number {
  const wa = axialToWorldNorm(a), wb = axialToWorldNorm(b);
  return Math.hypot(wa.x - wb.x, wa.y - wb.y);
}

function obstaclesAtZ(obstacles: readonly CollisionObstacle[], z?: number): CollisionObstacle[] {
  if (z == null) return [...obstacles];
  return obstacles.filter((o) =>
    (o.baseZ == null || z >= o.baseZ - 0.01) &&
    (o.topZ == null || z <= o.topZ + 0.01));
}

/** Push a point out of every expanded obstacle disc to
 *  its rim. A point on a heart is pushed away from
 *  `from` when given, else east. Iterated so a point
 *  wedged between two discs settles clear of both. */
export function resolvePointOutside(
  point: AxialPoint,
  obstacles: readonly CollisionObstacle[],
  bodyRadius: number,
  from?: AxialPoint,
  z?: number,
): AxialPoint {
  const obs = obstaclesAtZ(obstacles, z);
  let w = axialToWorldNorm(point);
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const o of obs) {
      const c = axialToWorldNorm(o);
      const reach = o.radius + bodyRadius;
      const dx = w.x - c.x, dy = w.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      moved = true;
      if (d < 1e-9) {
        let ux = 1, uy = 0;
        if (from) {
          const fw = axialToWorldNorm(from);
          const bx = w.x - fw.x, by = w.y - fw.y;
          const bd = Math.hypot(bx, by);
          if (bd > 1e-9) { ux = bx / bd; uy = by / bd; }
        }
        w = { x: c.x + ux * reach, y: c.y + uy * reach };
      } else {
        w = { x: c.x + (dx / d) * reach, y: c.y + (dy / d) * reach };
      }
    }
    if (!moved) break;
  }
  return worldNormToAxial(w.x, w.y);
}

export function pointClearOfObstacles(
  point: AxialPoint,
  obstacles: readonly CollisionObstacle[],
  bodyRadius: number,
  z?: number,
): boolean {
  return obstaclesAtZ(obstacles, z).every((o) =>
    worldNormDist(point, o) >= o.radius + bodyRadius - 1e-9);
}

/** Earliest entry of segment a->b into an expanded disc,
 *  as a fraction 0..1, or null when the segment stays
 *  clear. Starting inside counts as entry at 0. */
function segmentDiscEntry(
  a: { x: number; y: number }, b: { x: number; y: number },
  c: { x: number; y: number }, reach: number,
): number | null {
  const vx = b.x - a.x, vy = b.y - a.y;
  const fx = a.x - c.x, fy = a.y - c.y;
  const len2 = vx * vx + vy * vy;
  const startD2 = fx * fx + fy * fy;
  if (startD2 < reach * reach) return 0;
  if (len2 < 1e-12) return null;
  const bq = 2 * (fx * vx + fy * vy);
  const cq = startD2 - reach * reach;
  const disc = bq * bq - 4 * len2 * cq;
  if (disc < 0) return null;
  const t = (-bq - Math.sqrt(disc)) / (2 * len2);
  return t >= 0 && t <= 1 ? t : null;
}

export function segmentClearOfObstacles(
  from: AxialPoint, to: AxialPoint,
  obstacles: readonly CollisionObstacle[],
  bodyRadius: number,
  z?: number,
): boolean {
  const a = axialToWorldNorm(from), b = axialToWorldNorm(to);
  return obstaclesAtZ(obstacles, z).every((o) =>
    segmentDiscEntry(a, b, axialToWorldNorm(o), o.radius + bodyRadius) === null);
}

/** Move a body from `from` toward `to` without its core
 *  ever entering a solid: the step stops at the first
 *  disc it meets and slides along that disc's tangent
 *  with the remaining travel, so a body rounds the
 *  bastion instead of halting dead or phasing through.
 *  A body that starts inside a disc (a bastion raised
 *  where it stood, an old save) is set out to the rim
 *  first — escape is never barred. */
export function resolveSegmentOutside(
  from: AxialPoint, to: AxialPoint,
  obstacles: readonly CollisionObstacle[],
  bodyRadius: number,
  z?: number,
): AxialPoint {
  const obs = obstaclesAtZ(obstacles, z);
  if (!obs.length || bodyRadius < 0) return { ...to };
  const start = pointClearOfObstacles(from, obs, bodyRadius)
    ? from
    : resolvePointOutside(from, obs, bodyRadius, to);
  const a = axialToWorldNorm(start), b = axialToWorldNorm(to);
  let hit: { t: number; c: { x: number; y: number }; reach: number } | null = null;
  for (const o of obs) {
    const c = axialToWorldNorm(o);
    const reach = o.radius + bodyRadius;
    const t = segmentDiscEntry(a, b, c, reach);
    if (t !== null && (!hit || t < hit.t)) hit = { t, c, reach };
  }
  if (!hit) return { ...to };
  // Stand at the entry point, then slide the remaining
  // travel along the tangent; the slide itself is
  // resolved against every disc.
  const entry = { x: a.x + (b.x - a.x) * hit.t, y: a.y + (b.y - a.y) * hit.t };
  const nx = entry.x - hit.c.x, ny = entry.y - hit.c.y;
  const nd = Math.hypot(nx, ny) || 1;
  const ux = nx / nd, uy = ny / nd;
  const remX = b.x - entry.x, remY = b.y - entry.y;
  // Tangent projection: keep the share of the remaining
  // travel that runs along the disc, drop the share
  // that runs into it.
  const into = remX * ux + remY * uy;
  const tangent = {
    x: entry.x + remX - into * ux,
    y: entry.y + remY - into * uy,
  };
  const dest = worldNormToAxial(tangent.x, tangent.y);
  const entryAxial = worldNormToAxial(entry.x, entry.y);
  if (segmentClearOfObstacles(entryAxial, dest, obs, bodyRadius))
    return resolvePointOutside(dest, obs, bodyRadius, entryAxial);
  return resolvePointOutside(entryAxial, obs, bodyRadius, start);
}
