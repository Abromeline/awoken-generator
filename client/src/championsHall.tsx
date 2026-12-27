/* Champions Hall — Nigel, 2026-12-26: "switch this for the
   champions hall in the 3d world. as a buildable structure"
   (the Blender Geometry Nodes hall: Howl's Moving Castle +
   Mortal Engines traction city — tiered overhanging rooms,
   dark gothic brick towers, tall steeples/spires with tiles
   laid like SHINGLES, root-tendril legs, glowing pointed-arch
   windows, cyan root-light). One law every face: the parts
   below are instanced as a real mesh in the 3D seat and
   projected volumetric (painter-sorted, normal-shaded) on
   the flat face and build menu — never the old sprite.
   SCALE (Nigel, 2026-12-26): the base covers 90% of the
   territory it sits on — base diameter = 0.90 × territory
   width, in every face's own measure. */
export const CHAMPIONS_HALL_BASE_FRACTION = 0.90;
export type HallPartKind = "box" | "cyl" | "cone" | "arch" | "orb" | "prism";
export interface HallPart {
  kind: HallPartKind;
  x: number; y: number; z: number;      // centre, unit space: base diameter 1, z up from ground
  sx: number; sy: number; sz: number;   // full extents
  rotZ?: number; rotX?: number; rotY?: number;
  color: string; emissive?: boolean;
}
const BRICKS = ["#4a3f52", "#332c3d", "#4d5d70", "#3d3347"];
const STONE = "#6a6a74", CORE = "#241f2c", SLATE = "#3d5a78", TILE = "#527aa3";
const TIMBER = "#3a281a", ROOT = "#2e2118", IRON = "#33333a", GOLD = "#a87c2a";
const GLOW = "#ffb84d", DARKWIN = "#101c2c", CYAN = "#19e6f2";
function hash(seed: number, i: number) {
  let h = (seed * 2654435761 + i * 40503) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
/** The GN hall as parts, unit space. level 1..10 raises room
 *  tiers/towers a little; buildFrac 0..1 reveals by height
 *  while it is still rising. Base drum spans x/y −0.5..0.5. */
export function championsHallParts(seed = 26, level = 4, buildFrac = 1): HallPart[] {
  const P: HallPart[] = [];
  let n = 0;
  const add = (kind: HallPartKind, x: number, y: number, z: number, sx: number, sy: number, sz: number,
    color: string, extra: Partial<HallPart> = {}) =>
    P.push({ kind, x, y, z, sx, sy, sz, color, ...extra });
  const brick = () => BRICKS[Math.floor(hash(seed, n++) * BRICKS.length)];
  const lv = Math.max(1, Math.min(10, level));
  const tiers = Math.min(4, 1 + Math.floor(lv / 3));           // overhanging room tiers
  // traction-city base drum + iron bands (the 90% footprint)
  add("cyl", 0, 0, 0.045, 1.0, 1.0, 0.09, STONE);
  add("cyl", 0, 0, 0.095, 0.94, 0.94, 0.02, IRON);
  add("cyl", 0, 0, 0.015, 0.98, 0.98, 0.03, IRON);
  for (let i = 0; i < 28; i++) { // base brick courses
    const a = (i / 28) * Math.PI * 2;
    add("box", Math.cos(a) * 0.485, Math.sin(a) * 0.485, 0.045, 0.10, 0.03, 0.07, brick(), { rotZ: a + Math.PI / 2 });
  }
  // eight great root-tendril legs with splayed toes
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const f = sIdx / 3, r = 0.30 + f * 0.19, z = 0.16 - f * 0.13;
      add("cyl", ca * r, sa * r, z, 0.055 - f * 0.02, 0.055 - f * 0.02, 0.11, ROOT,
        { rotX: sa * 0.85, rotY: -ca * 0.85 });
    }
    for (let tIdx = -1; tIdx <= 1; tIdx++) {
      const ta = a + tIdx * 0.28;
      add("cyl", Math.cos(ta) * 0.455, Math.sin(ta) * 0.455, 0.012, 0.022, 0.022, 0.10, ROOT,
        { rotX: Math.sin(ta) * 1.35, rotY: -Math.cos(ta) * 1.35 });
    }
    add("orb", ca * 0.47, sa * 0.47, 0.035, 0.028, 0.028, 0.028, CYAN, { emissive: true });
  }
  // towers: central keep + east (tallest) + west + rear, brick courses
  const tower = (cx: number, cy: number, r: number, top: number, spireH: number) => {
    add("cyl", cx, cy, top / 2 + 0.08, r * 2, r * 2, top, CORE);
    const courses = Math.floor(top / 0.055);
    for (let c = 0; c < courses; c++) {
      const z = 0.11 + c * 0.055, around = Math.max(8, Math.floor(r * 44));
      for (let i = 0; i < around; i++) {
        const a = ((i + (c % 2) * 0.5) / around) * Math.PI * 2;
        add("box", cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, (2 * Math.PI * r) / around * 0.92, 0.028, 0.048,
          brick(), { rotZ: a + Math.PI / 2 });
      }
      if (c % 6 === 5) add("cyl", cx, cy, z + 0.03, r * 2 + 0.03, r * 2 + 0.03, 0.018, STONE); // string course
    }
    // crenellated crown + corner spirelets
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add("box", cx + Math.cos(a) * (r + 0.01), cy + Math.sin(a) * (r + 0.01), top + 0.11, 0.045, 0.03, 0.06, STONE, { rotZ: a });
    }
    // spire: slate cone + shingle tiles laid flat, overlapping downhill
    add("cone", cx, cy, top + 0.14 + spireH / 2, r * 2.15, r * 2.15, spireH, SLATE);
    const rows = Math.floor(spireH / 0.05);
    for (let row = 0; row < rows; row++) {
      const f = row / rows, z = top + 0.16 + f * spireH, rr = r * 1.08 * (1 - f * 0.92);
      const around = Math.max(5, Math.floor(rr * 52));
      for (let i = 0; i < around; i++) {
        const a = ((i + (row % 2) * 0.5) / around) * Math.PI * 2;
        add("box", cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z, (2 * Math.PI * rr) / around * 0.95, 0.075, 0.014,
          hash(seed, n++) > 0.5 ? TILE : SLATE, { rotZ: a + Math.PI / 2, rotX: Math.sin(a) * 0.62, rotY: -Math.cos(a) * 0.62 });
      }
    }
    add("orb", cx, cy, top + 0.16 + spireH + 0.035, 0.035, 0.035, 0.035, GOLD);
    add("orb", cx, cy, top + 0.16 + spireH + 0.085, 0.03, 0.03, 0.03, CYAN, { emissive: true });
    // glowing pointed-arch windows up the tower
    for (let wIdx = 0; wIdx < Math.floor(top / 0.22); wIdx++) {
      const a = -Math.PI / 2 + (wIdx % 2 ? 0.55 : -0.55), z = 0.30 + wIdx * 0.22;
      if (z > top) break;
      add("arch", cx + Math.cos(a) * (r + 0.012), cy + Math.sin(a) * (r + 0.012), z, 0.055, 0.02, 0.13,
        hash(seed, n++) > 0.22 ? GLOW : DARKWIN, { rotZ: a + Math.PI / 2, emissive: true });
    }
  };
  tower(0.17, 0.05, 0.175, 0.86 + lv * 0.012, 0.52);   // east, tallest
  tower(-0.20, 0.10, 0.135, 0.62, 0.42);               // west
  tower(0.02, 0.24, 0.12, 0.72, 0.46);                 // rear
  // central keep block behind the rooms
  add("box", -0.02, 0.10, 0.48, 0.42, 0.34, 0.80, CORE);
  for (let c = 0; c < 14; c++) for (let i = 0; i < 7; i++)
    add("box", -0.20 + i * 0.06, -0.075, 0.14 + c * 0.055, 0.055, 0.025, 0.048, brick());
  add("prism", -0.02, 0.10, 0.95, 0.48, 0.40, 0.16, SLATE);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) // keep roof shingles
    add("box", -0.22 + i * 0.057, -0.06 + row * 0.045, 0.90 + row * 0.038, 0.052, 0.07, 0.013, TILE, { rotX: -0.72 });
  // overhanging room tiers up the front, corbelled, shifting sideways
  for (let tIdx = 0; tIdx < tiers; tIdx++) {
    const w = 0.46 - tIdx * 0.045, z0 = 0.16 + tIdx * 0.185;
    const cx = -0.06 + (tIdx % 2 ? 0.045 : -0.02), cy = -0.16 - tIdx * 0.028;
    add("box", cx, cy, z0 + 0.085, w, 0.20, 0.17, CORE);
    for (let c = 0; c < 3; c++) for (let i = 0; i < Math.floor(w / 0.058); i++)
      add("box", cx - w / 2 + 0.03 + i * 0.058, cy - 0.105, z0 + 0.03 + c * 0.055, 0.053, 0.025, 0.048, brick());
    for (let i = 0; i < 4; i++) // diagonal corbel timbers
      add("box", cx - w / 2 + 0.06 + i * (w - 0.12) / 3, cy - 0.06, z0 - 0.035, 0.03, 0.16, 0.03, TIMBER, { rotX: 0.7 });
    const wins = 3 + (tIdx % 2);
    for (let i = 0; i < wins; i++)
      add("arch", cx - w / 2 + (i + 0.5) * (w / wins), cy - 0.115, z0 + 0.09, 0.05, 0.02, 0.115,
        hash(seed, n++) > 0.18 ? GLOW : DARKWIN, { emissive: true });
    add("box", cx, cy - 0.13, z0 + 0.012, w * 0.92, 0.05, 0.018, TIMBER); // balcony
    for (let i = 0; i < 9; i++)
      add("box", cx - w * 0.44 + i * w * 0.11, cy - 0.15, z0 + 0.045, 0.012, 0.012, 0.055, IRON);
    if (tIdx === tiers - 1) { // top room shingle roof
      add("prism", cx, cy, z0 + 0.225, w + 0.06, 0.27, 0.11, SLATE);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++)
        add("box", cx - w / 2 + i * (w / 7.4), cy - 0.11 + row * 0.05, z0 + 0.20 + row * 0.032, 0.055, 0.075, 0.013, TILE, { rotX: -0.66 });
    }
  }
  // side rooms jutting east/west at odd heights
  for (const [sx, sz] of [[-0.34, 0.52], [0.36, 0.40]] as const) {
    add("box", sx, -0.02, sz, 0.17, 0.19, 0.16, CORE);
    add("prism", sx, -0.02, sz + 0.115, 0.21, 0.24, 0.08, SLATE);
    add("arch", sx, -0.125, sz, 0.05, 0.02, 0.11, GLOW, { emissive: true });
    add("box", sx, -0.05, sz - 0.12, 0.03, 0.15, 0.03, TIMBER, { rotX: 0.7 });
  }
  // chimneys, pipes, climber tendrils with cyan tips
  add("box", -0.10, 0.16, 1.06, 0.06, 0.06, 0.20, brick());
  add("cyl", 0.30, -0.10, 0.55, 0.035, 0.035, 0.70, IRON);
  add("cyl", -0.30, -0.12, 0.42, 0.03, 0.03, 0.55, IRON);
  for (let i = 0; i < 14; i++) {
    const a = hash(seed, 500 + i) * Math.PI * 2, r = 0.30 + hash(seed, 600 + i) * 0.12;
    const z = 0.15 + hash(seed, 700 + i) * 0.55;
    add("cyl", Math.cos(a) * r, Math.sin(a) * r, z, 0.02, 0.02, 0.22, ROOT, { rotX: Math.sin(a) * 0.35, rotY: -Math.cos(a) * 0.35 });
    add("orb", Math.cos(a) * r, Math.sin(a) * r, z + 0.12, 0.022, 0.022, 0.022, CYAN, { emissive: true });
  }
  // great arched door, lanterns, steps
  add("arch", -0.06, -0.30, 0.16, 0.13, 0.03, 0.24, GLOW, { emissive: true });
  add("orb", -0.17, -0.32, 0.22, 0.03, 0.03, 0.03, CYAN, { emissive: true });
  add("orb", 0.05, -0.32, 0.22, 0.03, 0.03, 0.03, CYAN, { emissive: true });
  for (let i = 0; i < 3; i++)
    add("box", -0.06, -0.325 - i * 0.05, 0.055 - i * 0.018, 0.20 + i * 0.03, 0.06, 0.035, STONE);
  const maxZ = Math.max(...P.map((p) => p.z + p.sz / 2));
  const reveal = buildFrac >= 1 ? P : P.filter((p) => p.z <= maxZ * (0.15 + 0.85 * buildFrac));
  return reveal;
}
export function championsHallCensus(seed = 26, level = 4) {
  const parts = championsHallParts(seed, level);
  const xs = parts.map((p) => Math.hypot(p.x, p.y) + Math.min(p.sx, p.sy) / 2), ys = xs;
  return {
    form: "gn-mesh", parts: parts.length,
    baseFraction: CHAMPIONS_HALL_BASE_FRACTION,
    footprint: Math.max(...xs, ...ys) * 2,
    height: Math.max(...parts.map((p) => p.z + p.sz / 2)),
    glowWindows: parts.filter((p) => p.kind === "arch" && p.emissive).length,
    rootLegs: 8, spires: parts.filter((p) => p.kind === "cone").length,
  };
}
/* Volumetric projection for flat face / menu: same parts,
   three-quarter camera, painter-sorted, shaded — no sprite. */
const CAM_AZ = -0.55, CAM_EL = 0.30;
function project(x: number, y: number, z: number): [number, number, number] {
  const ca = Math.cos(CAM_AZ), sa = Math.sin(CAM_AZ), ce = Math.cos(CAM_EL), se = Math.sin(CAM_EL);
  const xr = x * ca + y * sa, yr = -x * sa + y * ca;
  return [xr, -(z * ce + yr * se), yr];
}
function shade(hex: string, f: number): string {
  const v = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((v >> 16) & 255) * f), g = Math.min(255, ((v >> 8) & 255) * f), b = Math.min(255, (v & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export function ChampionsHallSvg({ seed = 26, level = 4, size = 100, buildFrac = 1 }:
  { seed?: number; level?: number; size?: number; buildFrac?: number }) {
  const parts = championsHallParts(seed, level, buildFrac);
  const faces: { pts: string; depth: number; fill: string }[] = [];
  for (const p of parts) {
    const [cx, cy, depth] = project(p.x, p.y, p.z);
    if (p.kind === "orb") {
      faces.push({ pts: `circle:${cx},${cy},${p.sx / 2}`, depth, fill: p.color });
      continue;
    }
    if (p.kind === "arch") {
      const w = p.sx / 2, h = p.sz / 2;
      const pts = [[-w, -h], [w, -h], [w, h * 0.45], [0, h], [-w, h * 0.45]]
        .map(([dx, dz]) => { const [px, py] = project(p.x + dx, p.y, p.z + dz); return `${px},${py}`; }).join(" ");
      faces.push({ pts, depth: depth - 0.01, fill: p.color });
      continue;
    }
    // box/cyl/cone/prism as a shaded projected slab: top + front
    const hw = p.sx / 2, hd = p.sy / 2, hh = p.sz / 2;
    const topZ = p.kind === "cone" ? p.z + hh : p.z + hh;
    const corners: [number, number, number][] = [
      [p.x - hw, p.y - hd, p.z - hh], [p.x + hw, p.y - hd, p.z - hh],
      [p.x + hw, p.y - hd, topZ], [p.x - hw, p.y - hd, topZ]];
    const front = corners.map(([x, y, z]) => { const [px, py] = project(x, y, z); return `${px},${py}`; }).join(" ");
    faces.push({ pts: front, depth, fill: shade(p.color, p.emissive ? 1 : 0.82) });
    if (p.kind !== "cone") {
      const top = [[p.x - hw, p.y - hd, topZ], [p.x + hw, p.y - hd, topZ], [p.x + hw, p.y + hd, topZ], [p.x - hw, p.y + hd, topZ]]
        .map(([x, y, z]) => { const [px, py] = project(x, y, z); return `${px},${py}`; }).join(" ");
      faces.push({ pts: top, depth: depth + 0.001, fill: shade(p.color, 1.18) });
    }
    void cx; void cy;
  }
  faces.sort((a, b) => b.depth - a.depth);
  const S = size; // size = base diameter in px = 90% of territory width at call site
  return (
    <g data-champions-hall="gn-mesh" data-base-fraction={CHAMPIONS_HALL_BASE_FRACTION}>
      <g transform={`scale(${S})`}>
        {faces.map((f, i) => f.pts.startsWith("circle:")
          ? (() => { const [cx, cy, r] = f.pts.slice(7).split(",").map(Number);
              return <circle key={i} cx={cx} cy={cy} r={r} fill={f.fill} />; })()
          : <polygon key={i} points={f.pts} fill={f.fill} />)}
      </g>
    </g>
  );
}
export function ChampionsHallThumb({ size = 64, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} className={className} viewBox="-0.62 -1.62 1.24 1.72" aria-label="Hall of Champions">
      <ChampionsHallSvg size={1} />
    </svg>
  );
}
