/** MATTER EFFECTS (Nigel, 2026-12-21): one effects system
 *  for the one game — homeland and Table are the same game,
 *  so a shot, a death, a purification and a meteor wear the
 *  same matter on every face. This module is the shared
 *  reckoning: deterministic particle specs from a seed, and
 *  where each particle stands at a moment. The 3D face
 *  draws them instanced; the flat faces draw the same specs
 *  as SVG shards. No face invents its own effects.
 *
 *  Budget (iPad): the 3D instanced pool caps at
 *  FX_POOL_3D; a burst is FX_BURST shards, a death
 *  FX_DISSOLVE, a meteor FX_METEOR. Past the cap the oldest
 *  particles simply finish early — effects never grow the
 *  frame's work without bound. */
export const FX_POOL_3D = 900;
export const FX_BURST = 14;
export const FX_DISSOLVE = 26;
export const FX_METEOR = 34;
export const FX_PURIFY = 10;
/** PURIFY GLOW (Nigel, 2026-12-22): purification wears
 *  the glowshroom's glowing blue — sampled from his
 *  dream-shroom art's cap gradient (white-hot pole
 *  #FFFFFF, ice #D9FAFD, bright cyan body, saturated
 *  blue rim), the same values makeShroomCapTexture
 *  wears. Rings and motes both. */
export const PURIFY_GLOW = "#54DCEC";
export const PURIFY_GLOW_RIM = "#16BFFC";
export const FX_ORBIT_SHARDS = 3;

/** BLUEPRINT EFFECTS (Nigel, 2026-12-21): a graphed
 *  Launch/Attack carries its effect on the strike witness —
 *  style, trail shards, impact burst — clamped here too so
 *  no face ever draws past the budget. */
export interface ProjectileFx { style: "cluster" | "meteor" | "plain"; trail: number; burst: number }
export function clampFx(fx?: { style?: string; trail?: number; burst?: number } | null): ProjectileFx | null {
  if (!fx) return null;
  const style = fx.style === "meteor" || fx.style === "plain" ? fx.style : "cluster";
  return { style,
    trail: style === "plain" ? 0 : Math.min(12, Math.max(0, Math.round(fx.trail ?? FX_ORBIT_SHARDS))),
    burst: Math.min(60, Math.max(0, Math.round(fx.burst ?? FX_BURST))) };
}

export const ELEMENT_FX: Record<string, string> = {
  root: "#8fae5f", tide: "#5fa8bf", sky: "#aebcf0",
  stone: "#c2a06a", fire: "#e07a45", neutral: "#d8d2c2",
  dark: "#8a3ffc",
  web: "#e8f2f0",
};

/** PROJECTILE FACES (Nigel, 2026-12-21): types must LOOK
 *  different, and particles are small glowing ember bits,
 *  not hex shards. One face table every seat reads. */
export const PROJECTILE_FACE: Record<string, { color: string; core: string; ember: number; coreScale: number }> = {
  dark:  { color: "#8a3ffc", core: "#2a1038", ember: 0.8, coreScale: 1 },     // violet-black shards
  web:   { color: "#e8f2f0", core: "#cfe4e2", ember: 0.55, coreScale: 0.9 },  // pale strands
  stone: { color: "#9a7d5a", core: "#6e5a42", ember: 1.5, coreScale: 1.3 },   // heavy chunks + dust
  fire:  { color: "#ff7a2a", core: "#ffb347", ember: 0.9, coreScale: 1.05 },  // embers + flame trail
};
export const faceForElement = (el?: string | null) => PROJECTILE_FACE[el ?? ""] ?? null;

export function fxRng(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FxSpec {
  /** launch velocity, in the face's own units per second */
  vx: number; vy: number; vz: number;
  /** birth offset from the event point */
  ox: number; oy: number; oz: number;
  size: number; spin: number; phase: number;
  /** seconds this particle lives */
  life: number;
  /** gravity multiplier; negative rises (purify light) */
  grav: number;
  /** per-particle transparency (Nigel, 2026-12-22:
   *  random per mote); absent = fully opaque */
  alpha?: number;
}

/** An impact burst: shards thrown outward and up, falling
 *  under brick gravity, bouncing once at the floor in the
 *  reckoning below, then settling. */
export function burstSpecs(seed: number, count = FX_BURST, power = 1): FxSpec[] {
  const rng = fxRng(seed);
  const out: FxSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const sp = (0.35 + rng() * 0.85) * power;
    out.push({
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      vz: (0.7 + rng() * 1.1) * power,
      ox: 0, oy: 0, oz: 0,
      size: 0.5 + rng() * 0.9, spin: (rng() - 0.5) * 9,
      phase: rng() * Math.PI * 2,
      life: 0.75 + rng() * 0.55, grav: 1,
    });
  }
  return out;
}

/** A death dissolve: the body's matter comes apart where it
 *  died — specks born through its height, drifting out and
 *  falling to the ground it fell on. */
export function dissolveSpecs(seed: number, count = FX_DISSOLVE): FxSpec[] {
  const rng = fxRng(seed * 7 + 13);
  const out: FxSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const r = rng() * 0.45;
    out.push({
      vx: Math.cos(ang) * (0.15 + rng() * 0.5),
      vy: Math.sin(ang) * (0.15 + rng() * 0.5),
      vz: 0.25 + rng() * 0.7,
      ox: Math.cos(ang) * r, oy: Math.sin(ang) * r,
      oz: rng() * 1.6,
      size: 0.45 + rng() * 0.85, spin: (rng() - 0.5) * 7,
      phase: rng() * Math.PI * 2,
      life: 1.0 + rng() * 0.7, grav: 1,
    });
  }
  return out;
}

/** Purification light (tuned Nigel, 2026-12-22): a slow
 *  constant stream lifting away, not puffs — motes are
 *  emitted one at a time on a short cadence (the seats
 *  emit; see advanceFx), rise slowly, live long, and
 *  each carries its own random transparency. */
export function purifySpecs(seed: number, count = FX_PURIFY): FxSpec[] {
  const rng = fxRng(seed * 31 + 7);
  const out: FxSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const r = rng() * 0.5;
    out.push({
      vx: Math.cos(ang) * 0.05, vy: Math.sin(ang) * 0.05,
      vz: 0.26 + rng() * 0.34,
      ox: Math.cos(ang) * r, oy: Math.sin(ang) * r, oz: rng() * 0.25,
      size: 0.35 + rng() * 0.55, spin: (rng() - 0.5) * 2,
      phase: rng() * Math.PI * 2,
      life: 2.6 + rng() * 1.9, grav: -0.03,
      alpha: 0.22 + rng() * 0.78,
    });
  }
  return out;
}

/** Where a particle stands t seconds after its birth.
 *  `unit` scales velocities/gravity into the face's units
 *  (world units in 3D, land units on the flat faces);
 *  `floorZ` is the ground under the event in the same
 *  units, relative to the event point (0 = event height).
 *  Bounce: one bounce at the floor at 38% restitution,
 *  then it settles and fades where it lies. */
export function fxAt(spec: FxSpec, t: number, unit: number, floorZ = -Infinity) {
  const g = 6.2 * unit * spec.grav;
  let x = spec.ox * unit + spec.vx * unit * t;
  let y = spec.oy * unit + spec.vy * unit * t;
  let z = spec.oz * unit + spec.vz * unit * t - 0.5 * g * t * t;
  let settled = false;
  if (spec.grav > 0 && Number.isFinite(floorZ)) {
    // time of first floor touch, then one bounce
    const vz0 = spec.vz * unit, z0 = spec.oz * unit;
    const disc = vz0 * vz0 + 2 * g * (z0 - floorZ);
    if (disc > 0) {
      const tHit = (vz0 + Math.sqrt(disc)) / g;
      if (t > tHit) {
        const vHit = Math.sqrt(disc);
        const tb = t - tHit;
        const zb = floorZ + vHit * 0.38 * tb - 0.5 * g * tb * tb;
        if (zb <= floorZ && tb > 0.05) { z = floorZ; settled = true; }
        else z = Math.max(floorZ, zb);
        // horizontal travel eases out after the bounce
        const drag = Math.exp(-tb * 2.4);
        x = spec.ox * unit + spec.vx * unit * (tHit + (1 - drag) / 2.4);
        y = spec.oy * unit + spec.vy * unit * (tHit + (1 - drag) / 2.4);
      }
    }
  }
  const fade = t > spec.life * 0.72 ? Math.max(0, 1 - (t - spec.life * 0.72) / (spec.life * 0.28)) : 1;
  return { x, y, z, alpha: fade * (spec.alpha ?? 1), settled, rot: spec.phase + spec.spin * t };
}

/** The shards orbiting a projectile's core: offsets around
 *  the core at time t (seconds), radius in face units. */
export function orbitShardAt(index: number, t: number, radius: number, count = FX_ORBIT_SHARDS) {
  const ang = t * 9 + (index * Math.PI * 2) / Math.max(1, count);
  return {
    x: Math.cos(ang) * radius,
    y: Math.sin(ang) * radius * 0.55,
    z: Math.sin(ang * 1.7) * radius * 0.4,
    rot: ang * 2,
  };
}

/** WEB PROJECTILE (Nigel, 2026-12-21): not a shard and
 *  not a meteor — glowing white lines connecting its
 *  particles like a web. Nodes ride around and behind the
 *  flight point; every near pair is strung. The same node
 *  reckoning spreads at impact (webLinks over burst
 *  positions). */
export function webNodeAt(index: number, t: number, radius: number, count = 9) {
  const a = (index / Math.max(1, count)) * Math.PI * 2 + Math.sin(t * 3 + index) * 0.35;
  const ring = index === 0 ? 0 : radius * (0.45 + 0.55 * ((index * 37) % 10) / 9);
  return {
    x: Math.cos(a) * ring - radius * 0.55 * ((index * 53) % 10) / 9,
    y: Math.sin(a) * ring * 0.72,
    z: Math.sin(a * 1.6 + t * 4) * radius * 0.3,
  };
}
export function webLinks<T extends { x: number; y: number }>(pts: T[], maxDist: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
    if (d <= maxDist) out.push([i, j]);
  }
  return out;
}
/** ARC TRACE (Nigel, 2026-12-21): flipbook afterimages
 *  stand at these earlier fractions of the road, each
 *  turned onto the arc's tangent there — the frames trace
 *  the arc of the projectile's path. */
export const ARC_TRACE_BACK = [0.035, 0.07, 0.11, 0.16];

/** A ground ring's measure at t: radius grows, alpha falls. */
export function ringAt(t: number, maxR: number, life = 0.55) {
  const k = Math.min(1, t / life);
  return { r: maxR * (0.25 + 0.75 * (1 - (1 - k) * (1 - k))), alpha: (1 - k) * 0.85 };
}
