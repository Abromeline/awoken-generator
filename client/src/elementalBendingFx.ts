/** ELEMENTAL BENDING (Nigel, 2026-12-23): Stone, Root,
 * Fire and Sky Awokin bend their element the way Tide
 * bends water — matched to their whims, and the bending
 * effects the world (server whim intents plant / imbue /
 * bend-stone / bend-sky lay sprigs, imbued fire and column
 * attunement banks; brick work stays real brick entities).
 * This module is the shared reckoning every face draws:
 * whether an Awokin is working its element (never an
 * idle/defend pose — Nigel, 2026-12-24), where the
 * matter it is working stands, and the specs it sheds. Particle
 * physics by element: stone dust falls and settles, root
 * motes rise and settle into grass, fire embers rise and
 * cool (fade), sky air spirals up the vortex. Caps keep
 * the iPad budget: at most BEND_MAX_AWOKIN drawn bending
 * at once, BEND_ORBIT_MAX bodies each. */
import { fxRng, type FxSpec } from "./matterFx";

export const BEND_ELEMENTS = ["stone", "root", "fire", "sky"] as const;
export type BendElement = (typeof BEND_ELEMENTS)[number];
export type BendMode = "defend" | "work" | "idle";
export const BEND_MAX_AWOKIN = 12;
export const BEND_ORBIT_MAX = 8;

/** SCALE TRUTH (Nigel's photo, 2026-12-23): the first
 * bending drew Stone guard bricks 2.85x a real map brick
 * (hexBrickGeometry scaled 0.52) on a 2.5-3.1 orbit, so
 * they read as a conjured cluster — a facade. Bodies now
 * stand at world grain: a Stone guard brick IS one map
 * brick (prism radius LATTICE_S/sqrt3, one edge tall, the
 * carried-brick road), the other bodies are sprite
 * measures under the figure's own height (4.2), and the
 * orbit clears the body without leaving its attention.
 * Tide orb/wave sizes reckon from the volume actually
 * drawn, capped — never a territory-wide sphere for a
 * few level-cells of water. Keeper measures, flagged. */
export const BEND_STONE_BRICK_R = (8.05 / 17) / Math.sqrt(3); // PRISM_R
export const BEND_BODY_SIZE: Record<BendElement, number> = {
  stone: BEND_STONE_BRICK_R * 2, root: 0.95, fire: 0.85, sky: 0.7,
};
export function bendOrbitRadius(mode: BendMode): number {
  return mode === "defend" ? 2.0 : mode === "work" ? 1.8 : 1.6;
}
/** Orb radius from drawn volume (level-cells): cube-root
 * growth, capped at 1.5 world units (under figure height). */
export function tideOrbRadius(volume: number): number {
  return Math.min(1.5, Math.max(0.34, 0.42 * Math.cbrt(Math.max(0.5, volume))));
}
/** Wave wall half-width / height / curl from body size
 * (server size 1..3), capped under two territories wide
 * and one figure tall. */
export function tideWaveDims(size: number): { halfW: number; h: number; curl: number } {
  const s = Math.max(0.5, Math.min(3, size || 1));
  return { halfW: Math.min(5.5, 2.2 + s * 1.6), h: Math.min(4.2, 1.8 + s * 1.2),
    curl: Math.min(2.4, 0.9 + s * 0.6) };
}

/** The whim intent each element's bending rides. Tide's
 * bending is its own build (orb/wave); it is not claimed
 * here. */
export const BEND_INTENT: Record<BendElement, string> = {
  stone: "bend-stone", root: "plant", fire: "imbue", sky: "bend-sky",
};
export const isBendElement = (el?: string | null): el is BendElement =>
  (BEND_ELEMENTS as readonly string[]).includes(el ?? "");

/** Mode from the served life: a foe within awareness is
 * defended against first; the element's own whim intent
 * (or brick work, which is Stone's bending made land) is
 * work; wandering/rest is idle bending. Anything else
 * (orders, march, purify) is not bending — null. */
export function bendMode(el: string | null | undefined, intent: string | null | undefined,
    _foeNear?: boolean): BendMode | null {
  // NO POSE (Nigel's photo, 2026-12-24): orbiting bodies
  // while idle/wandering, or merely because a foe stood
  // near, were the only evidence of bending and effected
  // nothing he could see. Bending now shows only while
  // the element's own whim is being worked; the landed
  // effect itself is served as a bend-work event and
  // drawn streaming into the columns it changed
  // (recordBendWork server-side, both faces). Defend
  // bending effects the world on the landed strike
  // (wall/sprigs/vine/imbued/bank) and rides that event,
  // never an orbit pose.
  if (!isBendElement(el)) return null;
  if (intent === BEND_INTENT[el]) return "work";
  if (intent === "mountain" || intent === "raise" || intent === "mine") return "work";
  return null;
}

/** Orbiting bodies by Power, capped. Defend carries more
 * matter than idle. Keeper measures, flagged for Nigel. */
export function bendOrbitCount(el: BendElement, mode: BendMode, power = 2): number {
  const base = mode === "defend" ? 5 : mode === "work" ? 4 : 3;
  return Math.min(BEND_ORBIT_MAX, base + Math.floor(Math.max(0, power) / 3));
}

/** Where orbiting body `index` stands at t seconds,
 * relative to the Awokin, in face units (radius ~1).
 * Stone: a guard ring of hex bricks turning level.
 * Root: motes/sprigs spiralling up and out.
 * Fire: embers orbiting and drifting upward, cooling.
 * Sky: a vortex funnel — radius grows with height. */
export function bendOrbitAt(el: BendElement, index: number, count: number,
    t: number, mode: BendMode) {
  const speed = mode === "defend" ? 2.6 : mode === "work" ? 1.7 : 0.9;
  const a = t * speed + (index * Math.PI * 2) / Math.max(1, count);
  const lift = (index % 3) / 2; // 0, .5, 1 tiers
  switch (el) {
    case "stone": return { x: Math.cos(a), y: Math.sin(a) * 0.72,
      z: 0.55 + lift * 0.5 + Math.sin(t * 2 + index) * 0.05, rot: a, alpha: 1 };
    case "root": { const ph = (t * 0.22 + index / Math.max(1, count)) % 1;
      return { x: Math.cos(a) * (0.45 + ph * 0.55), y: Math.sin(a) * (0.35 + ph * 0.4),
        z: ph * 1.5, rot: a, alpha: 1 - ph * 0.55 }; }
    case "fire": { const ph = (t * 0.3 + index / Math.max(1, count)) % 1;
      return { x: Math.cos(a) * (0.8 - ph * 0.25), y: Math.sin(a) * 0.58,
        z: 0.3 + ph * 1.4, rot: a * 2, alpha: 1 - ph }; }
    case "sky": { const ph = (t * 0.35 + index / Math.max(1, count)) % 1;
      const rad = 0.35 + ph * (mode === "defend" ? 1.15 : 0.75);
      return { x: Math.cos(a * 1.6) * rad, y: Math.sin(a * 1.6) * rad * 0.72,
        z: ph * 1.9, rot: a * 1.6, alpha: 0.85 - ph * 0.5 }; }
  }
}

/** Particles shed while bending, deterministic by seed.
 * Gravity signs are the physics: stone dust falls (grav
 * 1, bounces/settles in fxAt), root motes barely fall
 * after rising, fire embers rise against gravity and
 * cool by alpha, sky air spirals up (tangential launch,
 * negative gravity). Defend sheds faster/wider. */
export function bendSpecs(el: BendElement, seed: number, count = 3,
    mode: BendMode = "idle"): FxSpec[] {
  const rng = fxRng(seed * 17 + el.length * 131);
  const out: FxSpec[] = [];
  const push = mode === "defend" ? 1.7 : mode === "work" ? 1.25 : 0.8;
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const r = 0.35 + rng() * 0.65;
    const base: FxSpec = { vx: 0, vy: 0, vz: 0,
      ox: Math.cos(ang) * r, oy: Math.sin(ang) * r * 0.72, oz: rng() * 0.5,
      size: 0.4 + rng() * 0.6, spin: (rng() - 0.5) * 6,
      phase: rng() * Math.PI * 2, life: 1.1 + rng() * 0.9, grav: 1,
      alpha: 0.35 + rng() * 0.65 };
    if (el === "stone") { // dust shed off the ring, falls
      base.vx = Math.cos(ang) * 0.22 * push; base.vy = Math.sin(ang) * 0.22 * push;
      base.vz = 0.25 * push; base.grav = 1; base.oz = 0.5 + rng() * 0.7;
    } else if (el === "root") { // motes rise, then settle
      base.vx = Math.cos(ang) * 0.1; base.vy = Math.sin(ang) * 0.1;
      base.vz = 0.5 * push; base.grav = 0.16; base.life = 1.8 + rng();
    } else if (el === "fire") { // embers rise and cool
      base.vx = (rng() - 0.5) * 0.25; base.vy = (rng() - 0.5) * 0.25;
      base.vz = 0.85 * push; base.grav = -0.22; base.life = 0.9 + rng() * 0.8;
    } else { // sky: tangential launch up the funnel
      base.vx = -Math.sin(ang) * 0.9 * push; base.vy = Math.cos(ang) * 0.9 * push;
      base.vz = 0.7 * push; base.grav = -0.3; base.life = 1.2 + rng() * 0.8;
    }
    out.push(base);
  }
  return out;
}
