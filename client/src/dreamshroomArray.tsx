/* Dreamshroom array — Nigel, 2026-12-25: replace the 2D
   dreamshrooms with an array of the Blender dreamshroom
   (your_files/dreamshroom-blender/dreamshroom.py, from his
   dream-shroom art). One law every face: wide tilted conical
   cap, pointed rim, white core to saturated CYAN rim (never blue-grey, Nigel 2026-12-26), exactly ONE
   stem per mushroom meeting the CENTRE of the cap underside,
   stem height varies per mushroom and grows over time ONE AT
   A TIME (Nigel, 2026-12-25), cap and stem radii grow in
   proportion to stem height, stem CURVED with a BULB at its
   bottom, top still meeting the cap underside centre.
   Bioluminescent cyan GILLS under every cap, ambient-occlusion
   shading (dark under cap / at bulb / ground contact), textured
   cap+stem, layered cyan light, taller stem variation
   (Nigel, 2026-12-25). TRUE 3D FORM on every face (Nigel,
   2026-12-25, "the mushrooms went from 3d to 2d"): the flat/
   Table/menu faces render the same volumetric mesh — cap lathe
   with crown peak and tilt, conical gill underside with blade
   fins, curved tube stem with bulb — painter-sorted and shaded
   by face normal, never a flat silhouette projection. */
export interface DreamshroomSpec {
  dx: number; dy: number; heightFactor: number; yaw: number; lean: number;
  stemHeight: number; capRadius: number; capHeight: number;
  stemNeck: number; stemBase: number;
  order: number; localGrowth: number; curve: number; curveDir: number; bulbRadius: number; gillGlow: number;
  capPeak: number; tilt: number; gillDepth: number;
}
/** Measured cap profile (radius,height) rim->crown, Blender script. */
export const DREAMSHROOM_PROFILE: [number, number][] = [
  [0.02,0],[0.35,0.015],[0.68,0.045],[0.92,0.10],[1,0.16],[0.97,0.20],
  [0.82,0.27],[0.58,0.325],[0.32,0.355],[0.10,0.365],[0,0.37],
];
/** Cap rim underside ring (radius,height in profile units) and
 *  gill rings (radiusFrac, zFrac of capHeight). EXACT RIM
 *  ALIGNMENT (Nigel, 2026-12-25, "gills aren't lining up with
 *  the cap at the edges"): the gill OUTER ring IS the cap rim
 *  ring — same radius curve (pointed side + droop side), same
 *  x/y squash, same droop height — never inset or below it.
 *  Inner rings cone up to the hub; blade fins hang below the
 *  cone on inner rings only, so the edge itself stays clean. */
export const DREAMSHROOM_RIM: [number, number] = [0.97, 0.09];
export const DREAMSHROOM_GILL_RINGS: [number, number][] = [
  [0, 0.34], [0.45, 0.30], [0.80, 0.26], [DREAMSHROOM_RIM[0], DREAMSHROOM_RIM[1] / 0.37],
];
/** Attachment hub: centre of cap underside, as a fraction of
 *  capHeight. Cap tilt pivots HERE and the stem top embeds to
 *  HERE — pivoting below the cap shifted the whole cap sideways
 *  off its stem (Nigel, 2026-12-26: "caps are attached to the
 *  wrong side of the stem"). */
export const DREAMSHROOM_HUB_Z_FRAC = 0.34;
function hash(seed: number, i: number) {
  let h = (seed * 2654435761 + i * 40503) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
/** Stem centreline offset at f (0 cap centre -> 1 bulb base):
 *  zero at the cap, bowing out through the middle, settling
 *  over the bulb. Radius: slim neck/middle, BULB near bottom. */
export function dreamshroomStemOffset(s: DreamshroomSpec, f: number): number {
  return s.curve * Math.sin(Math.min(1, f) * Math.PI * 0.82);
}
export function dreamshroomStemRadius(s: DreamshroomSpec, f: number): number {
  const bulb = s.bulbRadius * Math.exp(-Math.pow((f - 0.87) / 0.14, 2));
  const taper = f > 0.96 ? Math.max(0.25, 1 - (f - 0.96) * 14) : 1;
  return (s.stemNeck + (s.stemBase - s.stemNeck) * Math.pow(f, 1.7) + bulb) * taper;
}
/** Array of mushrooms: one tall heart, ring of varied heights.
 *  growth 0..1 grows them ONE AT A TIME in order (heart first,
 *  then round the ring): each finishes before the next starts.
 *  Cap/radii/curve/bulb all proportional to current stem. */
export function dreamshroomArray(seed: number, growth: number, baseHeight = 1): DreamshroomSpec[] {
  const g = Math.max(0, Math.min(1, growth));
  const out: DreamshroomSpec[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const ring = i === 0 ? 0 : 0.9 + hash(seed, i * 3) * 0.55; // larger mushroom ring (Nigel 2026-12-26): caps clear each other, no clump
    const a = i === 0 ? 0 : (i - 1) / (n - 1) * Math.PI * 2 + hash(seed, i) * 0.7;
    const heightFactor = i === 0 ? 1.7 : 0.25 + Math.pow(hash(seed, i * 7), 1.6) * 1.4; // wide size variation, not similar (Nigel 2026-12-26)
    const local = Math.max(0, Math.min(1, g * n - i));
    const eased = local * local * (3 - 2 * local);
    const stemHeight = baseHeight * heightFactor * (0.03 + 0.97 * eased);
    const capRadius = baseHeight * Math.pow(heightFactor, 0.6) * 0.62 * (0.03 + 0.97 * eased); // cap grows with stem, tall stems not giant-capped
    out.push({
      dx: Math.cos(a) * ring, dy: Math.sin(a) * ring, heightFactor,
      yaw: hash(seed, i * 11) * Math.PI * 2, lean: (hash(seed, i * 13) - 0.5) * 0.14,
      stemHeight, capRadius, capHeight: capRadius * 0.78,
      stemNeck: capRadius * 0.07, stemBase: capRadius * 0.13,
      order: i, localGrowth: local,
      curve: stemHeight * (0.13 + hash(seed, i * 17) * 0.11),
      curveDir: hash(seed, i * 19) * Math.PI * 2,
      bulbRadius: capRadius * 0.10, gillGlow: 0.65 + hash(seed, i * 23) * 0.35,
      capPeak: capRadius * 0.30, tilt: 0.10 + hash(seed, i * 29) * 0.12,
      gillDepth: capRadius * 0.78 * DREAMSHROOM_HUB_Z_FRAC,
    });
  }
  return out;
}
export function dreamshroomGrowth(building: any, now = Date.now()): number {
  if (!building || building.status === "building") return 0;
  const readyAt = building.readyAt ? new Date(building.readyAt).getTime() : now;
  const last = building.lastHarvestAt ? new Date(building.lastHarvestAt).getTime() : readyAt;
  const growMs = (building.growHours ?? 4) * 3600000;
  return Math.max(0, Math.min(1, (now - last) / growMs));
}
/* ── TRUE 3D FORM, EVERY FACE ──────────────────────────────
   The flat/Table/menu faces build the SAME volumetric mesh
   the 3D seat builds (cap lathe + crown peak + tilt, conical
   gill underside with blade fins, curved tube stem + bulb),
   project it from a three-quarter camera, painter-sort every
   face by depth and shade by face normal against the key
   light, with baked ambient occlusion. No silhouette, no
   flat projection (Nigel, 2026-12-25). */
type V3 = [number, number, number];
interface MeshFace { pts: [number, number][]; depth: number; fill: string }
const CAM_AZ = -0.62, CAM_EL = 0.24;
const LIGHT: V3 = (() => { const v: V3 = [-0.45, -0.62, 0.64]; const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; })();
function project(p: V3): [number, number, number] {
  const ca = Math.cos(CAM_AZ), sa = Math.sin(CAM_AZ), ce = Math.cos(CAM_EL), se = Math.sin(CAM_EL);
  const xr = p[0] * ca + p[1] * sa, yr = -p[0] * sa + p[1] * ca;
  return [xr, -(p[2] * ce + yr * se), yr];   // far ground rises on screen; depth = yr
}
function shade(base: [number, number, number], quad: V3[], emissive = 0, jitter = 0): string {
  const [a, b, c] = quad;
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
  const diff = Math.abs(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
  const k = Math.min(1.25, (0.34 + 0.78 * diff) * (1 - emissive) + emissive * 1.05) * (1 + jitter);
  const q = (x: number) => Math.max(0, Math.min(255, Math.round(x * k / 16) * 16));
  return `rgb(${q(base[0])},${q(base[1])},${q(base[2])})`;
}
function ringFaces(rings: V3[][], colors: [number, number, number][], emissive: number, out: MeshFace[], seedJitter: number) {
  for (let j = 0; j < rings.length - 1; j++) {
    const seg = rings[j].length;
    for (let i = 0; i < seg; i++) {
      const quad = [rings[j][i], rings[j][(i + 1) % seg], rings[j + 1][(i + 1) % seg], rings[j + 1][i]];
      const pr = quad.map(project);
      const jitter = (((seedJitter + j * 31 + i * 17) % 7) - 3) * 0.016; // speckle texture
      out.push({ pts: pr.map(p => [p[0], p[1]] as [number, number]),
        depth: pr.reduce((s, p) => s + p[2], 0) / 4,
        fill: shade(colors[j], quad, emissive, jitter) });
    }
  }
}
function mushroomFaces(s: DreamshroomSpec, ox: number, oy: number, scale: number, out: MeshFace[]) {
  const ct = Math.cos(s.tilt), st = Math.sin(s.tilt), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
  const hubZ = s.gillDepth;
  const capPlace = (x: number, y: number, z: number): V3 => {
    const zr = z - hubZ;
    const x2 = x * ct + zr * st, z2 = hubZ - x * st + zr * ct; // tilt pivots at attachment hub, cap stays centred on stem
    return [ox + (x2 * cy - y * sy) * scale, oy + (x2 * sy + y * cy) * scale,
            (s.stemHeight + z2) * scale];
  };
  // cap lathe with crown peak, pointed rim, droop
  const seg = 15, capRings: V3[][] = [], capCols: [number, number, number][] = [];
  for (const [r, h] of [DREAMSHROOM_RIM, ...DREAMSHROOM_PROFILE.slice(4)] as [number, number][]) {
    const ring: V3[] = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const rr = r * s.capRadius * (1 + 0.16 * Math.pow(Math.max(0, ca), 3)) * (1 - 0.05 * Math.max(0, -ca));
      const x = rr * ca * 1.02, y = rr * sa * 0.92;
      const peak = h > 0.15 ? s.capPeak * Math.exp(-(((x + 0.18 * s.capRadius) ** 2 + y * y) / (0.16 * s.capRadius * s.capRadius))) : 0;
      ring.push(capPlace(x, y, h / 0.37 * s.capHeight + peak - 0.07 * Math.max(0, -ca) * r * s.capRadius));
    }
    capRings.push(ring);
    const t = Math.pow(Math.min(1, r), 0.55) * (1 - 0.55 * (h / 0.37));
    const ao = 0.78 + 0.22 * (h / 0.37);
    capCols.push([(120 + (0 - 120) * t) * ao, 255 * ao, 255 * ao]); // white core -> saturated cyan, never blue-grey
  }
  ringFaces(capRings, capCols, 0.22, out, s.order * 101);
  // conical gill underside with blade fins hanging below the cone
  const blades = 30, gillRings: V3[][] = [], gillCols: [number, number, number][] = [];
  for (const [rf, zf] of DREAMSHROOM_GILL_RINGS) {
    const ring: V3[] = [];
    for (let i = 0; i < blades; i++) {
      const a = i / blades * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const rr = rf * s.capRadius * (1 + 0.16 * Math.pow(Math.max(0, ca), 3)) * (1 - 0.05 * Math.max(0, -ca));
      const fin = i % 2 === 0 && rf > 0.1 && rf < 0.9;
      ring.push(capPlace(rr * ca * 1.02, rr * sa * 0.92,
        zf * s.capHeight - (fin ? s.capHeight * 0.20 : 0) - 0.07 * Math.max(0, -ca) * rf * s.capRadius));
    }
    gillRings.push(ring);
    gillCols.push([0, 255 * s.gillGlow, 255 * s.gillGlow]);
  }
  // alternate blade brightness by splitting emissive shade via jitter seed
  ringFaces(gillRings, gillCols, 0.85, out, s.order * 57 + 3);
  // curved tube stem with bulb, top at cap underside centre
  const rings = 12, sseg = 10, stemRings: V3[][] = [], stemCols: [number, number, number][] = [];
  for (let j = 0; j <= rings; j++) {
    const f = j / rings, off = dreamshroomStemOffset(s, f), rad = dreamshroomStemRadius(s, f);
    const cx = Math.cos(s.curveDir) * off, cyy = Math.sin(s.curveDir) * off;
    const ring: V3[] = [];
    for (let i = 0; i < sseg; i++) {
      const a = i / sseg * Math.PI * 2;
      ring.push([ox + (cx + Math.cos(a) * rad) * scale, oy + (cyy + Math.sin(a) * rad) * scale,
                 (s.stemHeight + s.gillDepth) * (1 - f) * scale]); // stem top embeds to attachment hub
    }
    stemRings.push(ring);
    const ao = Math.max(0.35, Math.min(1, f < 0.2 ? 0.5 + f * 2.4 : f > 0.82 ? 1 - (f - 0.82) * 1.7 : 1));
    stemCols.push([70 * ao, 255 * ao, 255 * ao]);
  }
  ringFaces(stemRings, stemCols, 0.18, out, s.order * 71 + 9);
}
const meshCache = new Map<string, { paths: { d: string; fill: string }[]; faces: number; specs: DreamshroomSpec[] }>();
function volumetricPaths(seed: number, growth: number, size: number) {
  const key = `${seed}|${Math.round(growth * 40)}|${Math.round(size)}`;
  const hit = meshCache.get(key); if (hit) return hit;
  const specs = dreamshroomArray(seed, growth, size * 0.62);
  const faces: MeshFace[] = [];
  for (const s of specs) mushroomFaces(s, s.dx * size, s.dy * size, 1, faces);
  faces.sort((a, b) => b.depth - a.depth);   // painter: far faces first
  const band = Math.max(4, size * 0.22);
  const groups = new Map<string, { d: string; fill: string; depth: number }>();
  for (const f of faces) {
    const key = `${f.fill}|${Math.round(f.depth / band)}`;
    const d = f.pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("") + "Z";
    const g = groups.get(key);
    if (g) g.d += d; else groups.set(key, { d, fill: f.fill, depth: Math.round(f.depth / band) * band });
  }
  const paths = [...groups.values()].sort((a, b) => b.depth - a.depth);
  const out = { paths, faces: faces.length, specs };
  if (meshCache.size > 96) meshCache.clear();
  meshCache.set(key, out);
  return out;
}
/** Flat/Table face: the volumetric mesh itself, shaded in the
 *  round. Stem top lands at cap underside centre by construction. */
export function DreamshroomArraySvg({ seed, growth, size }: { seed: number; growth: number; size: number }) {
  const { paths, faces, specs } = volumetricPaths(seed, growth, size);
  const gid = `dsh-${seed}`;
  return (
    <g className="dreamshroom-array" data-dreamshroom-array={specs.length}
       data-dreamshroom-form="volumetric-3d" data-dreamshroom-faces={faces} pointerEvents="none">
      <defs>
        <filter id={`${gid}-glow`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation={Math.max(1.5, size * 0.05)} />
        </filter>
      </defs>
      {specs.map((s, i) => (
        <g key={`shadow-${i}`} data-stem-height={s.stemHeight.toFixed(3)} data-cap-radius={s.capRadius.toFixed(3)}
           data-order={s.order} data-local-growth={s.localGrowth.toFixed(3)} data-bulb={s.bulbRadius.toFixed(3)}
           data-gill-glow={s.gillGlow.toFixed(3)} data-cap-peak={s.capPeak.toFixed(3)} data-tilt={s.tilt.toFixed(3)}>
          <ellipse cx={project([s.dx * size, s.dy * size, 0])[0]} cy={project([s.dx * size, s.dy * size, 0])[1] + size * 0.012}
                   rx={s.capRadius * 1.15} ry={s.capRadius * 0.34} fill="#02141c" opacity={0.40} />
          <ellipse cx={project([s.dx * size, s.dy * size, s.stemHeight * 0.72])[0]} cy={project([s.dx * size, s.dy * size, s.stemHeight * 0.72])[1]}
                   rx={s.capRadius * 1.45} ry={s.capRadius * 0.85} fill="#00eaff"
                   opacity={0.16 * s.gillGlow} filter={`url(#${gid}-glow)`} />
        </g>
      ))}
      {paths.map((p, i) => <path key={i} d={p.d} fill={p.fill} stroke={p.fill} strokeWidth={0.4} strokeLinejoin="round" />)}
    </g>
  );
}

/** Menu/panel thumb: the same volumetric mesh, full-grown.
 *  No 2D shroom sprite or silhouette anywhere (Nigel, 2026-12-25). */
export function DreamshroomThumb({ seed = 7, growth = 1, className }: { seed?: number; growth?: number; className?: string }) {
  return (
    <svg viewBox="-52 -118 104 126" className={className} role="img" aria-label="Dream Shroom" data-dreamshroom-thumb="volumetric-3d">
      <DreamshroomArraySvg seed={seed} growth={growth} size={62} />
    </svg>
  );
}
