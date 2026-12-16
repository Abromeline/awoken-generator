// FALLING-BRICK GRAVITY (Nigel, 2026-12-15): "Gravity for
// falling bricks only, land stays free." A brick that is
// let go, thrown, or shed by erosion falls under gravity —
// accelerating, tumbling, bouncing once small, then
// settling as the same real brick on the column the server
// settled it on. Land, floating islands, fire levitation
// and telekinetic flight (Awokin clusters, loot and dark
// retrieval moved by mind) are NOT this law: they stay
// free, exactly as ruled before.
//
// The server is authoritative: it settles the brick first
// (the standing settle laws, unchanged) and serves the
// flight — from/to in column coords (i, j) with z counted
// in hexes at the brick's FOOT, the gravity and bounce it
// fell under, and the measured timing. This module is the
// one reckoning of that flight's pose, so the seat draws
// the fall the server served, never a glide of its own:
//
//   fall:   z = fromZ − ½·g·t²        (t = √(2h/g) to land)
//   bounce: z = toZ + e·√(2gh)·t − ½·g·t², one small bounce
//   settle: a short decaying rock onto the column top.
//
// Horizontal travel is a projectile's: constant velocity
// until impact, then friction stops it dead on the column
// (an erosion shed tips first, so its sideways travel
// eases in). The tumble is a whole flip (two for a long
// throw) about a horizontal axis snapped to the hex's own
// symmetry bearings, so the brick lands footprint-true.

export type FallingBrickKind = "drop" | "thrown" | "erosion";

export interface FallingBrickFlight {
  brickId: number;
  element: string;
  kind: FallingBrickKind;
  /** release point, column coords; z = foot, in hexes */
  fromI: number; fromJ: number; fromZ: number;
  /** settled column; z = foot resting on the column top */
  toI: number; toJ: number; toZ: number;
  startedAt: number;
  fallMs: number;
  bounceMs: number;
  settleMs: number;
  /** hexes per second² — Keeper measure, flagged for Nigel */
  gravity: number;
  /** bounce restitution — Keeper measure, flagged */
  restitution: number;
  flips: number;
  /** tumble axis bearing, degrees in world xy */
  tumbleAxisDeg: number;
}

export interface FallingPose {
  i: number; j: number; z: number;
  /** tumble angle, radians about the served axis */
  pitch: number;
  phase: "waiting" | "falling" | "bounce" | "settling" | "done";
}

/** The pose of a served falling brick at a moment. */
export function fallingPoseAt(f: FallingBrickFlight, nowMs: number): FallingPose {
  const tMs = nowMs - f.startedAt;
  const h = Math.max(0, f.fromZ - f.toZ);
  const totalPitch = f.flips * Math.PI * 2;
  if (tMs < 0)
    return { i: f.fromI, j: f.fromJ, z: f.fromZ, pitch: 0, phase: "waiting" };
  if (tMs < f.fallMs) {
    const t = tMs / 1000;
    const u = f.fallMs > 0 ? tMs / f.fallMs : 1;
    // A shed brick tips over the edge before it drops, so
    // its sideways travel eases in; a dropped/thrown brick
    // keeps its projectile velocity from the first instant.
    const side = f.kind === "erosion" ? Math.pow(u, 1.4) : u;
    return {
      i: f.fromI + (f.toI - f.fromI) * side,
      j: f.fromJ + (f.toJ - f.fromJ) * side,
      z: Math.max(f.toZ, f.fromZ - 0.5 * f.gravity * t * t),
      pitch: totalPitch * 0.82 * u,
      phase: "falling",
    };
  }
  const bounceT = tMs - f.fallMs;
  if (bounceT < f.bounceMs) {
    const t = bounceT / 1000;
    const vUp = f.restitution * Math.sqrt(2 * f.gravity * h);
    const v = f.bounceMs > 0 ? bounceT / f.bounceMs : 1;
    return {
      i: f.toI, j: f.toJ,
      z: Math.max(f.toZ, f.toZ + vUp * t - 0.5 * f.gravity * t * t),
      // the flip finishes through the bounce, easing out
      pitch: totalPitch * (0.82 + 0.18 * (1 - (1 - v) * (1 - v))),
      phase: "bounce",
    };
  }
  const settleT = bounceT - f.bounceMs;
  if (settleT < f.settleMs) {
    const v = f.settleMs > 0 ? settleT / f.settleMs : 1;
    return {
      i: f.toI, j: f.toJ, z: f.toZ,
      // a small decaying rock, footprint-true at rest
      pitch: totalPitch + Math.sin(v * Math.PI) * 0.07 * (1 - v),
      phase: "settling",
    };
  }
  return { i: f.toI, j: f.toJ, z: f.toZ, pitch: totalPitch, phase: "done" };
}

/** When the whole fall (fall + bounce + settle) is over. */
export function fallingEndsAt(f: FallingBrickFlight): number {
  return f.startedAt + f.fallMs + f.bounceMs + f.settleMs;
}
