// AWOKIN v0.8 3D — THE MATTER GENERATION (Piece 1, Nigel
// 2026-12-05). The voxel land is GENERATED, never stored: this
// module works out every column of every hex from the tile
// record getTerritory already serves, by the recipe in the
// design of record (awokin-elemental-matter-voxel-engine-
// design-2026-12-05.md §3, Amendments 1–5): seeded per tile so
// the same land shows the same face on every machine and every
// visit; five layers (skeleton, earth, skin, life, water) drawn
// from separate seeds so one layer's change never reshuffles
// the others. Heights are NOT one of the dealt layers: a world
// is born level (Amendment 23, Nigel, 2026-12-06) — every
// column of a tile stands at the tile's served crown, and
// every step in the world sits at a tile boundary, tracing
// to the attunement that raised the tile (Amendment 20). The
// one relief the generator reads rather than deals is a
// column's attunement offset (Amendment 24): column-grain
// attune acts raise individual tiny columns, the server
// stores the offsets as the tile's difference list, and a
// column stands at crown + its offset — so within-tile
// relief exists, and every cube of it is attunement's work.
//
// The grain is Nigel's finer division for the standing
// footprint (Amendment 28, 2026-12-08: "divide the tiles up
// a whole lot more so that the awoken can raise ... the
// three columns that that awoken is on directly"): 17 prisms
// across a hex, completed by the owned wedge ring (the border
// patch completion, Nigel 2026-12-06): every lattice point
// belongs to exactly one tile, its nearest centre, so a tile
// draws 289 columns and no crack runs along a border. The
// tile centres keep their exact old world spacing; only the
// division inside each hex is finer. ONE LEVEL = ONE HEX
// (Nigel, 2026-12-10 14:15): a territory level is one hex
// cube tall, so a territory rising one level rises exactly
// one hex — the old two-cubes-per-level measure is struck.
//
// CURSED GROUND STANDS IN 3D (Nigel, 2026-12-15, striking
// the 2026-12-06 invisibility): a cursed territory is made
// of the same multiple small hex columns as clean ground,
// wearing dark deep blue-green cursed rock — never one territory
// prism, never empty sky a figure hovers over. And never
// low detail either (Nigel, 2026-12-16): cursed ground
// keeps its small hex columns at every distance — the
// seat's per-tile chunking carries the cost.

import type { TerritoryTile } from "./api";

/** The engine version rides in every seed (design §6): a
 *  recipe revision re-faces every land at once, so the version
 *  changes only by Nigel's word (open call 10). */
export const VOXEL_ENGINE_VERSION = 1;

/** Tile-centre spacing in world units — unchanged from the
 *  11-across land (1.15 · 7), so the finer grain moves no
 *  tile, figure, camera frame or island. */
export const TILE_CENTRE_SPACING = 1.15 * 7;
/** Hex patch radius in lattice steps. 17 across was measured
 *  against 11 / 15 / 17 / 21 / 23 on the Nigel-shaped land:
 *  289 owned columns a tile (against 121), about twice the
 *  near land triangles, where 23 across more than triples
 *  them. */
export const PATCH_RADIUS = 8;
export const COLUMN_LATTICE_STEP = 2 * PATCH_RADIUS + 1;
/** The column lattice step at 17 across. */
export const LATTICE_S = TILE_CENTRE_SPACING / COLUMN_LATTICE_STEP;
const SQRT3_2 = Math.sqrt(3) / 2;
/** One territory level, in hexes: ONE (Nigel, 2026-12-10
 *  14:15 — "One tile level should be one hex cube"). Every
 *  level-to-height conversion in the 3D voxel path reads
 *  this; the 2D/Table faces keep their own tray lift and
 *  never read this module. */
export const CUBES_PER_LEVEL = 1;
/** HEX HEIGHT = ONE EDGE (Nigel, 2026-12-10 14:53, confirmed
 *  on the pancake pictures 15:03 — "one edge is good"): a hex
 *  is only as tall as one of its edges. The edge is the prism
 *  radius S/√3 (≈0.273 world units at 17 across, was 1), so
 *  the land is wide and low and a mountain is earned hex by
 *  hex. Column top/bottom/crown stay counted in HEXES; every
 *  world-z conversion in the 3D seat reads hexZ(). */
export const HEX_EDGE = LATTICE_S / Math.sqrt(3);
export const HEX_HEIGHT = HEX_EDGE;
/** A height counted in hexes → world z. */
export function hexZ(hexes: number): number { return hexes * HEX_HEIGHT; }

/** THE CURSED SHADOW (Nigel, 2026-12-16: "put a shadow over
 *  the cursed lands to add atmosphere, make the shadow fade
 *  at the edge of purified land"). A vertex-colour multiplier
 *  dealt at mesh build — no extra mesh, light or draw call:
 *  nothing at the purified edge, deepening smoothly across
 *  the first cursed territory to CURSED_SHADOW_DEPTH, full
 *  shadow beyond. The fade completing inside one territory
 *  is load-bearing: purifying a tile already mesh-dirties
 *  its ring of neighbours (reckonMeshDirty), so the fade
 *  re-deals around the new edge with no wider rebuild.
 *  Depth and reach are Keeper measures for Nigel's eye. */
export const CURSED_SHADOW_DEPTH = 0.36;
export const CURSED_SHADOW_FADE = TILE_CENTRE_SPACING;
export function cursedShadowAt(
  x: number, y: number,
  cleanCentres: readonly { x: number; y: number }[],
): [number, number, number] {
  let nearest = Infinity;
  for (const c of cleanCentres) {
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < nearest) nearest = d;
  }
  // depth into the curse past the purified edge: a clean
  // territory's apothem is half the centre spacing
  const depth = nearest - TILE_CENTRE_SPACING / 2;
  const t = Math.min(1, Math.max(0, depth / CURSED_SHADOW_FADE));
  const s = t * t * (3 - 2 * t); // smoothstep: no visible seam either end
  const f = 1 - (1 - CURSED_SHADOW_DEPTH) * s;
  // the shadow cools as it deepens — blue holds, red sinks
  return [f * (1 - 0.14 * s), f * (1 - 0.04 * s), Math.min(1, f * (1 + 0.1 * s))];
}
export type CursedShadowFn = (x: number, y: number) => [number, number, number];
/** The shadow over one cursed tile, reckoned against the
 *  purified centres near enough to lighten it; undefined
 *  over clean ground. Cached by vertex seat — the same
 *  seat repeats every hex layer of a column. */
export function cursedShadowFor(land: GenLand, gt: GenTile): CursedShadowFn | undefined {
  if (!gt.tile.cursed) return undefined;
  const reach = TILE_CENTRE_SPACING * 2.6;
  const clean = land.tiles
    .filter((g) => !g.tile.cursed && Math.hypot(g.cx - gt.cx, g.cy - gt.cy) < reach)
    .map((g) => ({ x: g.cx, y: g.cy }));
  const cache = new Map<string, [number, number, number]>();
  return (x, y) => {
    const k = `${x.toFixed(3)},${y.toFixed(3)}`;
    let v = cache.get(k);
    if (!v) { v = cursedShadowAt(x, y, clean); cache.set(k, v); }
    return v;
  };
}
/** THE APPROVED UNDERSIDE (Nigel, 2026-12-10 14:15–14:33,
 *  approved on pictures): the straight edge runs 2 hexes
 *  below the surface and after −2 the hexes begin stepping
 *  down in number into ONE joined taper under the whole
 *  island — no fixed floor, no 10-hex cliff. A mountain /
 *  raised column pushes its bottom down equally: one block
 *  on top, one on the bottom, making occasional extra
 *  points beyond the overall taper. The taper fall below
 *  the straight edge keeps the previously approved 7 hexes
 *  (the unruled part of the approved pictures). */
export const STRAIGHT_EDGE_HEXES = 2;
export const TAPER_DEPTH_CUBES = 7;

export type Skin =
  | "rock" | "rockFace" | "rockDark" | "wetrock" | "scree"
  | "dirt" | "grass" | "clay" | "skyrock" | "crust" | "crustDark" | "crustBright" | "darkgrowth" | "pad";

/* ── seeded draws (the studies' own hashes) ─────────────── */
export function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function hash3(a: number, b: number, c: number): number {
  let h = 2166136261;
  const mix = (n: number) => { h ^= Math.round(n * 997) & 0xffff; h = Math.imul(h, 16777619); h ^= h >>> 13; };
  mix(a * 7 + 13); mix(b * 13 + 71); mix(c * 29 + 7);
  return ((h >>> 0) % 10000) / 10000;
}

/** A tile's seed: its own identity (id + axial address) and the
 *  engine version. Tile ids are unique across every land in
 *  the world, so a land's face is its own; the address keeps
 *  the face steady if a record is ever re-read. */
function tileSeed(t: TerritoryTile, layer: number): number {
  return hashStr(`v${VOXEL_ENGINE_VERSION}:${t.id}:${t.q},${t.r}:L${layer}`);
}
function tileDraw(t: TerritoryTile, layer: number, salt: number): number {
  return hash3(t.id * 0.913 + salt * 17.31, t.q * 3.7 - t.r * 1.3, layer * 101 + salt);
}

/* ── axial helpers ──────────────────────────────────────── */
export function hexDist(dq: number, dr: number): number {
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
/** The six axial directions, in the lattice's own order. */
export const AXIAL_DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

/** Lattice axial → world (the studies' pointy lattice). */
export function latticeToWorld(i: number, j: number): { x: number; y: number } {
  return { x: LATTICE_S * (i + j / 2), y: LATTICE_S * SQRT3_2 * j };
}
/** A tile's centre in lattice axial: hexes tile the plane when
 *  their centres stand 2·PATCH_RADIUS+1 steps apart. */
export function tileCentreLattice(q: number, r: number): { i: number; j: number } {
  const step = 2 * PATCH_RADIUS + 1;
  return { i: step * q, j: step * r };
}
export function tileCentreWorld(q: number, r: number): { x: number; y: number } {
  const c = tileCentreLattice(q, r);
  return latticeToWorld(c.i, c.j);
}
/** Fractional tile axial (the tap door's own measure) → world. */
export function axialToWorld(q: number, r: number): { x: number; y: number } {
  const step = 2 * PATCH_RADIUS + 1;
  return latticeToWorld(step * q, step * r);
}
export function worldToAxial(x: number, y: number): { q: number; r: number } {
  const step = 2 * PATCH_RADIUS + 1;
  const j = y / (LATTICE_S * SQRT3_2);
  const i = x / LATTICE_S - j / 2;
  return { q: i / step, r: j / step };
}

/** The patch offsets: every lattice step within the hex. */
export const PATCH_OFFSETS: { di: number; dj: number; dist: number }[] = (() => {
  const out: { di: number; dj: number; dist: number }[] = [];
  for (let di = -PATCH_RADIUS; di <= PATCH_RADIUS; di++) {
    for (let dj = -PATCH_RADIUS; dj <= PATCH_RADIUS; dj++) {
      const d = hexDist(di, dj);
      if (d <= PATCH_RADIUS) out.push({ di, dj, dist: d });
    }
  }
  return out;
})();

/** The owned offsets: the patch, completed — the tile's true
 *  cell (the border patch completion, Nigel 2026-12-06 —
 *  "the hexes from tile to tile aren't lining up well"; the
 *  tile rotation, Nigel 2026-12-06, over the top-down close
 *  pictures: "the triangular hex shaped gap at the edge of
 *  each tile — a tile should instead line up with the edge
 *  of the columns of the next hex"). The 91-point patch
 *  cannot tile the plane, and worse, it stands rotated
 *  against the lattice it lives on: its six corner points
 *  stand at bearings 0°+60k° from the centre — the very
 *  bearings the neighbouring tile centres stand at — so each
 *  tile points its corners at its neighbours and its flat
 *  sides face the junctions, leaving the wedge between the
 *  patches owned by no tile and drawn by none: along each
 *  border the two patches touch at exactly one column pair,
 *  and the rest of the border is a trench of orphan points
 *  (24 on the probe island, 280 on Nigel's land, counted by
 *  scripts/census-voxel-tiles.mjs). Here every lattice point
 *  is assigned to its NEAREST tile centre, in exact integer
 *  arithmetic: a point is owned by the centre it is strictly
 *  nearest, and the points that stand exactly between two
 *  centres are given to one fixed side — the side the offset's
 *  determinant with the neighbour's direction favours — the
 *  same rule from every tile, so a tied point is claimed by
 *  exactly one of the two. A partition by construction: no
 *  point is drawn twice and none is orphaned. A tile's owned
 *  set is the patch points plus the wedge its nearest-centre
 *  share adds, out to the vertex points where three tiles'
 *  shares meet; tied points fall to the determinant's side.
 *  The
 *  owned set's flat sides face the neighbour bearings and
 *  its corners stand toward the junctions — the same
 *  orientation the columns themselves obey (prism corners at
 *  30°+60k°, radius S/√3) — and the boundary two tiles share
 *  is a full run of shared column edges, not one pair.
 *  The rule reads only the offset, so every tile owns the
 *  same 289-point shape, and a column is drawn exactly when
 *  its owner tile is drawn — a clean tile bordering ground
 *  that is not drawn keeps its full completed patch, apron
 *  and all, and points owned by an undrawn tile stay undrawn.
 *  Tops are the tile's crown plus any stored attunement
 *  offset; generation deals no relief of its own. */
/** Whether a tile owns the lattice point at this offset
 *  from its centre — the partition rule OWNED_OFFSETS is
 *  dealt by, named so columnOwnerQR can invert it. */
function ownsOffset(di: number, dj: number): boolean {
  const step = 2 * PATCH_RADIUS + 1; // centre spacing, in lattice steps
  const d0 = hexDist(di, dj);
  for (const [dq, dr] of AXIAL_DIRS) {
    const dn = hexDist(di - step * dq, dj - step * dr);
    if (dn < d0) return false; // a neighbour centre is nearer
    // exactly between the two centres: the determinant of
    // the neighbour's direction with the offset picks one
    // fixed side — from the neighbour's frame the same
    // point scores the opposite sign, so exactly one of
    // the two tiles claims it
    if (dn === d0 && dq * dj - dr * di <= 0) return false;
  }
  return true;
}
export const OWNED_OFFSETS: { di: number; dj: number; dist: number }[] = (() => {
  const step = 2 * PATCH_RADIUS + 1; // centre spacing, in lattice steps
  const owns = ownsOffset;
  const out: { di: number; dj: number; dist: number }[] = [];
  for (let di = -step; di <= step; di++) {
    for (let dj = -step; dj <= step; dj++) {
      const d = hexDist(di, dj);
      if (owns(di, dj)) out.push({ di, dj, dist: d });
    }
  }
  return out;
})();

/** The tile address that owns a lattice column — the
 *  partition rule inverted: of the centres around the
 *  point, exactly one owns it. The dirty-column reckoning
 *  reads rim adjacency by ownership, not by the column
 *  map, whose entry a rubble heap's patch can stand over. */
export function columnOwnerQR(i: number, j: number): { q: number; r: number } {
  const step = 2 * PATCH_RADIUS + 1;
  const q0 = Math.floor(i / step), r0 = Math.floor(j / step);
  for (let q = q0 - 1; q <= q0 + 1; q++)
    for (let r = r0 - 1; r <= r0 + 1; r++)
      if (ownsOffset(i - step * q, j - step * r)) return { q, r };
  return { q: q0, r: r0 };
}

/** The owned patch's outermost ring, in lattice steps. */
export const TAPER_RINGS = OWNED_OFFSETS.reduce((m, o) => Math.max(m, o.dist), 0);
/** How many hexes deep a column stands below its territory
 *  surface under the approved underside: the straight 2,
 *  then the joined taper — at each deeper layer the ring
 *  threshold falls from the island's farthest column toward
 *  its centre over TAPER_DEPTH_CUBES layers, so fewer hexes
 *  occupy each deeper level and the centre column is
 *  deepest. This is the exact law the approved pictures
 *  were rendered and measured by (dist = lattice steps from
 *  the island centre column, maxDist = the island's
 *  farthest column). */
export function taperDepthCubes(dist: number, maxDist: number): number {
  let depth = STRAIGHT_EDGE_HEXES;
  for (let t = 1; t <= TAPER_DEPTH_CUBES; t++) {
    const thresh = maxDist - Math.ceil((t * maxDist) / TAPER_DEPTH_CUBES);
    if (dist <= thresh) depth = STRAIGHT_EDGE_HEXES + t;
  }
  return depth;
}

/** THE CURSED UNDERSIDE (Nigel, 2026-12-16: "i would like
 *  to see the bottoms of the cursed lands mirror the top
 *  more, like the purified lands do. and their stalactites
 *  should be more uniform and shared. the more tiles that
 *  are connected together the larger the underground mass
 *  can be"). One joined mass under the whole connected
 *  cursed region — never a per-territory flower pinched
 *  shallow at every border: a column's taper depth is
 *  dealt from its distance INWARD from the region's edge
 *  (the shared field every connected tile reads), so the
 *  stalactite profile runs unbroken across territory
 *  junctions, uniform where the mass is wide, and the
 *  more tiles stand connected the deeper and larger the
 *  mass under them grows. The top mirrors underneath,
 *  signed (the raise in generateTile): a raised column's
 *  stored thickness pushes its bottom down by the same
 *  count and a carved valley's underside rises by its
 *  depth, so a cursed mountain carries its point below
 *  and a river valley's mass thins under its floor. Keeper measures, flagged for Nigel's eye: one
 *  extra taper layer per 2 columns inward, at most
 *  CURSED_UNDERSIDE_MAX_EXTRA extra layers (a lone cursed
 *  territory centres ~6 deep; a wide connected mass
 *  reaches the 12-deep cap before the mountain push). */
export const CURSED_UNDERSIDE_STEPS_PER_LAYER = 2;
export const CURSED_UNDERSIDE_MAX_EXTRA = 10;
export function cursedTaperDepthCubes(edgeDist: number): number {
  return STRAIGHT_EDGE_HEXES + Math.min(
    CURSED_UNDERSIDE_MAX_EXTRA,
    Math.floor(Math.max(0, edgeDist) / CURSED_UNDERSIDE_STEPS_PER_LAYER));
}

interface CursedRegionDealing {
  /** Taper depth per cursed column, by lattice address. */
  depthByColumn: Map<string, number>;
  /** Each cursed tile's region: its deepest column, the
   *  region's greatest inward distance, and how many
   *  territories stand connected in it. */
  regionOf: Map<number, { centre: { i: number; j: number }; maxDist: number; tileCount: number }>;
}

/** Deal the cursed underside over every connected cursed
 *  region in the served land: BFS inward from each
 *  region's boundary columns (a column with any neighbour
 *  outside the region stands at the straight edge), depth
 *  growing with inward distance. Pure in the tile set —
 *  the same served rim deals the same mass on every
 *  machine. Ground beyond the served rim is not dealt:
 *  the mass the seat draws is the mass it can see, and it
 *  grows as purifying unlocks more cursed ground into
 *  sight (the region re-deals whole on any membership
 *  change, updateLand). */
function cursedRegionDealing(tiles: TerritoryTile[]): CursedRegionDealing {
  const depthByColumn = new Map<string, number>();
  const regionOf: CursedRegionDealing["regionOf"] = new Map();
  const cursedAt = new Map<string, TerritoryTile[]>();
  for (const t of tiles) if (t.cursed) {
    const k = `${t.q},${t.r}`;
    const list = cursedAt.get(k) ?? [];
    list.push(t); cursedAt.set(k, list);
  }
  const seenAt = new Set<string>();
  for (const start of cursedAt.values()) {
    const startKey = `${start[0].q},${start[0].r}`;
    if (seenAt.has(startKey)) continue;
    const members: TerritoryTile[] = [];
    const stack = [...start];
    seenAt.add(startKey);
    while (stack.length) {
      const m = stack.pop()!;
      members.push(m);
      for (const [dq, dr] of AXIAL_DIRS) {
        const k = `${m.q + dq},${m.r + dr}`;
        const ns = cursedAt.get(k);
        if (ns && !seenAt.has(k)) { seenAt.add(k); stack.push(...ns); }
      }
    }
    const cols = new Set<string>();
    for (const m of members) {
      const c = tileCentreLattice(m.q, m.r);
      for (const off of OWNED_OFFSETS) cols.add(`${c.i + off.di},${c.j + off.dj}`);
    }
    const edgeDist = new Map<string, number>();
    const queue: [number, number][] = [];
    for (const key of cols) {
      const [i, j] = key.split(",").map(Number);
      for (const [di, dj] of AXIAL_DIRS) {
        if (!cols.has(`${i + di},${j + dj}`)) { edgeDist.set(key, 0); queue.push([i, j]); break; }
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const [i, j] = queue[head];
      const d = edgeDist.get(`${i},${j}`)!;
      for (const [di, dj] of AXIAL_DIRS) {
        const k = `${i + di},${j + dj}`;
        if (cols.has(k) && !edgeDist.has(k)) { edgeDist.set(k, d + 1); queue.push([i + di, j + dj]); }
      }
    }
    let maxDist = 0, centre = { i: 0, j: 0 };
    for (const [key, d] of edgeDist) {
      depthByColumn.set(key, cursedTaperDepthCubes(d));
      if (d > maxDist) { maxDist = d; const [i, j] = key.split(",").map(Number); centre = { i, j }; }
    }
    if (!edgeDist.size) centre = tileCentreLattice(members[0].q, members[0].r);
    for (const m of members) regionOf.set(m.id, { centre, maxDist, tileCount: members.length });
  }
  return { depthByColumn, regionOf };
}

/* ── the generated land ─────────────────────────────────── */
export interface GenColumn {
  /** Lattice axial address (global — neighbours share edges). */
  i: number; j: number;
  x: number; y: number;
  /** Top and bottom cube levels (world z of the top face = top). */
  top: number; bottom: number;
  /** The column's attunement offset: cubes it stands above
   *  its tile's crown (Amendment 24). Generation never deals
   *  it — it is read from the tile's served difference list
   *  (TerritoryTile.columns), the stored record of column-
   *  grain attune acts. 0 for every column of an unshaped
   *  tile, which is every column at a world's birth. */
  offset: number;
  /** Fine surface eighths 0..7 atop whole bricks (2026-12-26). */
  eighths: number;
  skin: Skin;
  tileId: number;
  /** Distance from the tile centre, in steps. */
  dist: number;
  /** CUT AND LEVITATE (2026-12-06): the rubble stretch of
   *  this column's top, in cubes — settled rock a thrown peak
   *  left on this hex, counted in `top` and worn as scree.
   *  Zero on every column no peak has ever landed on. */
  rubble: number;
  /** THE APPROVED UNDERSIDE: hexes this column stands raised
   *  above its territory surface (positive offset + rubble).
   *  One block on top pushes the bottom down one block, so
   *  this is also its extra depth below the joined taper. */
  raise: number;
  /** Hexes from the territory surface to this column's
   *  lowest cube under the joined taper alone (straight 2 +
   *  taper layers), before the mountain push and before any
   *  cliff closure against a lower neighbour. */
  taperDepth: number;
  /** Floating island column (tile z>=2): slab + taper only,
   *  air and mist below — never filled to the ground. */
  floating?: boolean;
}
export interface GenTile {
  tile: TerritoryTile;
  cx: number; cy: number;
  /** The tile's crown level in cubes (its height, counted). */
  crown: number;
  /** Settled water surface for a basin tile, else null. */
  waterTop: number | null;
  /** THE APPROVED UNDERSIDE: this tile's island centre
   *  column (lattice address) and the island's farthest
   *  column distance from it — the joined taper is dealt
   *  from these. Cursed ground carries its connected
   *  region's deepest column and greatest inward distance
   *  instead (the cursed underside, 2026-12-16). */
  islandCentre: { i: number; j: number };
  islandMaxDist: number;
  columns: GenColumn[];
}
export interface GenLand {
  tiles: GenTile[];
  byTileId: Map<number, GenTile>;
  /** Every column in the land, by lattice address — the
   *  neighbour lookup the shell rule and the seatings read. */
  columns: Map<string, GenColumn>;
  centre: { x: number; y: number };
  radius: number;
}

export function crownOf(t: TerritoryTile): number {
  if (t.cursed) return 0;
  const h = typeof t.height === "number" ? t.height : Math.min(6, (t.traysSealed ?? 0) + 1);
  // A floating isle stands on its plane (z hexes over the
  // ground it left) — Air moves it between hexes whole.
  return Math.max(0, Math.min(6, h)) * CUBES_PER_LEVEL + Math.max(0, t.z ?? 0);
}

/** CUT AND LEVITATE (2026-12-06): the rubble a tile carries,
 *  dealt as a mound — a tile's rubble_height tray-levels of
 *  settled rock stand highest over the hex's centre and fall
 *  away toward its rim, scree-fashion, so a landed peak reads
 *  as a HILL and not a second stack. In cubes, at a patch
 *  offset's distance from the centre. Cursed ground deals
 *  these columns and no others: thrown rock rests where it
 *  fell, on cursed ground as on clean (Amendment 19). */
export function rubbleCubesAt(t: TerritoryTile, dist: number): number {
  const levels = Math.max(0, Math.floor(t.rubbleHeight ?? 0));
  if (levels <= 0) return 0;
  const cubes = levels * CUBES_PER_LEVEL;
  return Math.max(0, Math.round(cubes * (1 - dist / (PATCH_RADIUS + 1))));
}

function skinOfElement(el: string, draw: number): Skin {
  switch (el) {
    case "root": return "grass";
    case "stone": return "rock";
    case "sky": return "skyrock";
    case "tide": return "wetrock";
    case "fire": return "clay";
    default: return draw < 0.45 ? "dirt" : draw < 0.72 ? "grass" : "rock";
  }
}

/** The skin a column wears: the tile's own element claims most
 *  of the surface; the attunement ledger (mix) and a pressing
 *  attunement claim patches in proportion to their points —
 *  a half-attuned hex SHOWS half-converted ground (design §3,
 *  layer 3). */
function columnSkin(t: TerritoryTile, salt: number, purified = false): Skin {
  if (t.cursed && purified) {
    // PURIFY COLUMN BY COLUMN (Nigel, 2026-12-17): a
    // cleansed column stands clean inside the curse,
    // wearing its ground's element skin.
    return skinOfElement(t.element, tileDraw(t, 3, salt + 500));
  }
  if (t.cursed) {
    const d = tileDraw(t, 9, salt + 1300);
    return d < 0.34 ? "crustDark" : d < 0.72 ? "crust" : "crustBright";
  }
  if (t.building) return "pad";
  const own = skinOfElement(t.element, tileDraw(t, 3, salt + 500));
  const entries: { skin: Skin; w: number }[] = [{ skin: own, w: 1 }];
  if (t.mix) {
    for (const el of ["sky", "stone", "tide", "root"] as const) {
      const pts = t.mix[el] ?? 0;
      if (pts > 0) entries.push({ skin: skinOfElement(el, tileDraw(t, 3, salt + 700)), w: (pts / 10) * 0.9 });
    }
  }
  if (t.attuneElement && (t.attunePoints ?? 0) > 0) {
    entries.push({ skin: skinOfElement(t.attuneElement, tileDraw(t, 3, salt + 900)), w: ((t.attunePoints ?? 0) / 10) * 0.9 });
  }
  const total = entries.reduce((s, e) => s + e.w, 0);
  let u = tileDraw(t, 3, salt) * total;
  for (const e of entries) { u -= e.w; if (u <= 0) return e.skin; }
  return own;
}

/* ── THE APPROVED UNDERSIDE'S DEALING (Nigel, 2026-12-10
 *  14:15–14:33, approved on pictures) ──
 *  ONE joined taper under the whole island: an island is
 *  a run of clean tiles touching by the six axial
 *  directions (cursed ground breaks islands as it breaks
 *  the land). Its centre column is the owned column
 *  nearest the island columns' centroid; every column's
 *  taper depth is dealt from its lattice distance to that
 *  centre against the island's farthest column
 *  (taperDepthCubes) — straight 2 hexes below the surface,
 *  then hexes stepping down in number toward the centre.
 *  No fixed floor and no tallness dealing: a territory
 *  that rises a level carries its whole underside up one
 *  hex with it (the approved picture's raised centre),
 *  while a column raised ABOVE its territory surface —
 *  a mountain, attunement offset, settled rubble — pushes
 *  its bottom down by the same count, one block on top,
 *  one on the bottom, an extra point beyond the taper.
 *
 *  Dealt per island from clean-tile membership alone, so
 *  a brick dig/place, a founding column, a lake level or
 *  a height change never re-deals it — updateLand below
 *  reuses the standing dealing for exactly those changes
 *  and only re-deals whole when membership itself moves
 *  (a tile cursed or cleansed, a floating isle arriving
 *  or leaving, a tile added or removed). */
function islandMap(tiles: TerritoryTile[]): Map<number, { centre: { i: number; j: number }; maxDist: number }> {
  const islandOf = new Map<number, { centre: { i: number; j: number }; maxDist: number }>();
  const cleanAt = new Map<string, TerritoryTile>();
  // Bands never merge: floating land over ground is its own
  // island, dealt its own taper (2026-12-22).
  for (const t of tiles) if (!t.cursed) cleanAt.set(`${t.q},${t.r}:${(t.z ?? 0) >= 2 ? "f" : "g"}`, t);
  const seenAt = new Set<string>();
  for (const t of cleanAt.values()) {
    const startKey = `${t.q},${t.r}:${(t.z ?? 0) >= 2 ? "f" : "g"}`;
    if (seenAt.has(startKey)) continue;
    const members: TerritoryTile[] = [];
    const stack = [t];
    seenAt.add(startKey);
    while (stack.length) {
      const m = stack.pop()!;
      members.push(m);
      for (const [dq, dr] of AXIAL_DIRS) {
        const nk = `${m.q + dq},${m.r + dr}:${(m.z ?? 0) >= 2 ? "f" : "g"}`;
        const n = cleanAt.get(nk);
        if (n && !seenAt.has(nk)) { seenAt.add(nk); stack.push(n); }
      }
    }
    // the island's columns and their centroid, in lattice
    // steps; the centre column is the owned column nearest
    // it (ties to the first in a fixed scan, so the same
    // tiles deal the same centre on every machine)
    let si = 0, sj = 0, n = 0;
    for (const m of members) {
      const c = tileCentreLattice(m.q, m.r);
      for (const off of OWNED_OFFSETS) { si += c.i + off.di; sj += c.j + off.dj; n++; }
    }
    const ci = si / n, cj = sj / n;
    let centre = { i: 0, j: 0 }, bestD = Infinity;
    for (const m of members) {
      const c = tileCentreLattice(m.q, m.r);
      for (const off of OWNED_OFFSETS) {
        const i = c.i + off.di, j = c.j + off.dj;
        const d = (i - ci) ** 2 + (j - cj) ** 2;
        if (d < bestD) { bestD = d; centre = { i, j }; }
      }
    }
    let maxDist = 0;
    for (const m of members) {
      const c = tileCentreLattice(m.q, m.r);
      for (const off of OWNED_OFFSETS) {
        maxDist = Math.max(maxDist, hexDist(c.i + off.di - centre.i, c.j + off.dj - centre.j));
      }
    }
    for (const m of members) islandOf.set(m.id, { centre, maxDist });
  }
  return islandOf;
}

/** Generate one tile's columns from its served record.
 *  Pure in the tile, its neighbours' crowns (the water
 *  basin read) and its island's taper dealing — which is
 *  what lets updateLand regenerate a changed tile and
 *  its neighbours alone and land on exactly the columns
 *  generateLand would have dealt whole. Cliff closure
 *  against neighbouring columns is the caller's step. */
function generateTile(
  t: TerritoryTile,
  byAxial: Map<string, TerritoryTile>,
  islandOf: Map<number, { centre: { i: number; j: number }; maxDist: number }>,
  cursedDealing: CursedRegionDealing,
): GenTile {
  const crown = crownOf(t);
  const centre = tileCentreLattice(t.q, t.r);
  const cw = latticeToWorld(centre.i, centre.j);
  const cursed = !!t.cursed;
  if (cursed) {
    // CURSED SMALL HEXES (Nigel, 2026-12-15): the territory
    // is its 289 owned small hex columns, each dark deep blue-green shaded
    // cursed rock (columnSkin deals the shade). The height
    // map REGISTERS: a frontier tile's stored relief columns
    // (mountains, plains, river valleys — served in the
    // tile's difference list, frontier_relief stamp) stand
    // each small hex at crown + its own offset, exactly as
    // clean shaped columns stand; an unrelieved cursed tile
    // stands level at the crown. Settled rubble rides on
    // top as cursed rock too. Underside (Nigel,
    // 2026-12-16): ONE joined mass under the whole
    // connected cursed region, dealt from each column's
    // distance inward from the region's edge — uniform
    // shared stalactites across territory junctions, no
    // per-territory pinch, deeper the more tiles stand
    // connected — and the top mirrored underneath, signed:
    // a raised column pushes its bottom down by its stored
    // thickness and a carved valley's underside rises by
    // its depth, so the mass's lower face traces the
    // relief above it (at least the straight 2 of thickness
    // always stands). On purify the column joins the clean
    // island's approved underside, where a dug valley keeps
    // the taper depth — the cursed mirror is the stronger
    // reading of Nigel's word, flagged for his eye.
    const shaped = new Map<string, number>();
    const shapedEighths = new Map<string, number>();
    const shapedBottom = new Map<string, number>();
    const purifiedCols = new Set<string>();
    if (t.columns) for (const c of t.columns) {
      shaped.set(`${c.i},${c.j}`, c.offset);
      if (c.eighths) shapedEighths.set(`${c.i},${c.j}`, Math.max(0, Math.min(7, c.eighths)));
      if (typeof c.bottom === "number") shapedBottom.set(`${c.i},${c.j}`, c.bottom);
      if (c.purified) purifiedCols.add(`${c.i},${c.j}`);
    }
    const cols: GenColumn[] = [];
    for (const off of OWNED_OFFSETS) {
      const i = centre.i + off.di, j = centre.j + off.dj;
      const w = latticeToWorld(i, j);
      const rubble = rubbleCubesAt(t, off.dist);
      const taperDepth = cursedDealing.depthByColumn.get(`${i},${j}`) ?? STRAIGHT_EDGE_HEXES;
      const offset = shaped.get(`${i},${j}`) ?? 0;
      const mirror = offset < 0 ? offset
        : Math.max(shapedBottom.get(`${i},${j}`) ?? offset, offset);
      const raise = mirror + rubble;
      const eighths = shapedEighths.get(`${i},${j}`) ?? 0;
      const top = crown + offset + eighths / 8 + rubble;
      const bottom = Math.min(crown - taperDepth + 1 - raise, Math.floor(top) - 1);
      cols.push({
        i, j, x: w.x, y: w.y, top, bottom, offset, eighths,
        skin: columnSkin(t, i * 131 + j * 17, purifiedCols.has(`${i},${j}`)),
        tileId: t.id, dist: off.dist, rubble, raise, taperDepth, floating: (t.z ?? 0) >= 2,
      });
    }
    const region = cursedDealing.regionOf.get(t.id);
    return { tile: t, cx: cw.x, cy: cw.y, crown, waterTop: null,
      islandCentre: region?.centre ?? centre, islandMaxDist: region?.maxDist ?? 0, columns: cols };
  }
  // The tile's shaped columns (Amendment 24): the served
  // difference list, by lattice address. A column named
  // here stands its offset above the crown; every other
  // column stands at the crown — the list is attunement's
  // stored work, never a dealing of this generator's.
  const shaped = new Map<string, number>();
  const shapedEighths = new Map<string, number>();
  const shapedBottom = new Map<string, number>();
  if (t.columns) for (const c of t.columns) {
    shaped.set(`${c.i},${c.j}`, c.offset);
    if (c.eighths) shapedEighths.set(`${c.i},${c.j}`, Math.max(0, Math.min(7, c.eighths)));
    // PASSIVE LIVES: thickness is stored, not derived —
    // the bottom hex an Awokin flew underneath to place.
    if (typeof c.bottom === "number") shapedBottom.set(`${c.i},${c.j}`, c.bottom);
  }
  const island = islandOf.get(t.id) ?? { centre, maxDist: TAPER_RINGS };
  if (t.founding) {
    // A territory still building: ONLY the base hexes an
    // Awokin has placed draw — one hex per founded column,
    // centre-out — and the unplaced collection is open sky.
    // No taper is faked under a single placed hex; the
    // joined underside arrives when the territory stands
    // complete as land. (Keeper reading, flagged.)
    const cols: GenColumn[] = [];
    for (const c of t.columns ?? []) {
      const w = latticeToWorld(c.i, c.j);
      cols.push({
        i: c.i, j: c.j, x: w.x, y: w.y, top: crown, bottom: crown - 1,
        offset: 0, eighths: 0, skin: columnSkin(t, c.i * 131 + c.j * 17),
        tileId: t.id, dist: hexDist(c.i - centre.i, c.j - centre.j),
        rubble: 0, raise: 0, taperDepth: 1, floating: (t.z ?? 0) >= 2,
      });
    }
    return { tile: t, cx: cw.x, cy: cw.y, crown, waterTop: null,
      islandCentre: island.centre, islandMaxDist: island.maxDist, columns: cols };
  }
  // Neighbour crowns, by direction — the water layer's
  // read: a basin is a TILE-LEVEL low (its crown no higher
  // than every neighbour's), the only lows a level-born
  // world has (Amendment 23).
  const nCrowns = AXIAL_DIRS.map(([dq, dr]) => {
    const n = byAxial.get(`${t.q + dq},${t.r + dr}`);
    return n ? crownOf(n) : null;
  });
  const cols: GenColumn[] = [];
  for (const off of OWNED_OFFSETS) {
    const i = centre.i + off.di, j = centre.j + off.dj;
    const w = latticeToWorld(i, j);
    // NO BIRTH-RELIEF (Amendment 23, Nigel, 2026-12-06):
    // a world is born level. Every column of a tile stands
    // at the tile's one served height — generation deals no
    // relief of its own: no per-column crown variation or
    // hash jitter, no Amendment 1 peak dealing, no border
    // negotiation lean, no land-edge fall-away. Every step
    // in the world therefore sits exactly at a tile
    // boundary and traces to attunement, which is what
    // served tile heights ARE (Amendment 20: steps are
    // attunement's record).
    // CUT AND LEVITATE (2026-12-06): settled rubble rides
    // on top of the level-born ground — the mound profile
    // over this tile, counted into the column's top so
    // figures seat on the hill by the same seatTopAt every
    // figure reads.
    const rubble = rubbleCubesAt(t, off.dist);
    // The one height this generator does not deal but
    // READS: a shaped column's offset (Amendment 24) —
    // attunement's own stored work on that column, served
    // in the tile's difference list.
    const offset = shaped.get(`${i},${j}`) ?? 0;
    const eighths = shapedEighths.get(`${i},${j}`) ?? 0;
    const top = crown + offset + eighths / 8 + rubble;
    // The underside: THE APPROVED FORM (Nigel, 2026-12-10).
    // Straight 2 hexes below the territory surface, then
    // the island's one joined taper stepping down in
    // number toward its centre; a column raised above the
    // surface (mountain offset, settled rubble) pushes its
    // bottom down by the same count — one block on top,
    // one on the bottom. A dug column (negative offset)
    // keeps at least the straight 2 below its own lowered
    // surface. No column is narrowed or shaped: a full hex
    // prism, flat-bottomed, longer or shorter than its
    // neighbour; the shell rule skips buried stretches.
    const raise = (shapedBottom.get(`${i},${j}`) ?? Math.max(0, offset)) + rubble;
    const taperDepth = taperDepthCubes(
      hexDist(i - island.centre.i, j - island.centre.j), island.maxDist);
    const bottom = Math.min(crown - taperDepth + 1 - raise, Math.floor(top) - 1);
    cols.push({
      i, j, x: w.x, y: w.y, top, bottom, offset, eighths,
      skin: columnSkin(t, i * 131 + j * 17),
      tileId: t.id, dist: off.dist, rubble, raise, taperDepth, floating: (t.z ?? 0) >= 2,
    });
  }
  // Water (design §3 layer 5, first form): a tide hex that
  // sits in a dip — its crown no higher than every
  // neighbour's — holds water over its low columns.
  let waterTop: number | null = null;
  if (!cursed && (t.waterLevel ?? 0) > 0) {
    // Standing lake water the server holds (rim-contained,
    // raising the pool) — drawn at its true depth.
    waterTop = crown + (t.waterLevel ?? 0);
  } else if (!cursed && t.element === "tide") {
    const present = nCrowns.filter((c): c is number => c !== null);
    if (present.length > 0 && crown <= Math.min(...present)) waterTop = crown + 0.4;
  }
  return { tile: t, cx: cw.x, cy: cw.y, crown, waterTop, islandCentre: island.centre, islandMaxDist: island.maxDist, columns: cols };
}

/* CLIFF CLOSURE (Push 124's law under the new underside):
 * where a column stands more than the straight edge above
 * a drawn neighbour, its bottom extends down to that
 * neighbour's top so no air band opens under the cliff
 * and the underside never shows through. The straight 2
 * is the minimum edge; a tall cliff face is longer. Void
 * and cursed ground close nothing — the island's rim
 * keeps its approved taper edge. Applied to the named
 * columns against the land's whole column map; a column
 * outside the named set keeps its standing bottom, which
 * is sound exactly when its neighbours' tops stand —
 * the updateLand contract below. */
function cliffClose(colAt: (i: number, j: number) => GenColumn | undefined, cols: Iterable<GenColumn>) {
  for (const col of cols) {
    for (const [di, dj] of AXIAL_DIRS) {
      const n = colAt(col.i + di, col.j + dj);
      // FLOATING ISLAND (Nigel, 2026-12-22): a floating
      // column is slab + underside taper only — cliff
      // closure never fills it down to the ground below.
      // The air gap (and mist) under it is the point.
      if (n && !!col.floating === !!n.floating && col.bottom > n.top + 1) col.bottom = n.top + 1;
    }
  }
}

/** The land's frame: counted from every tile's CENTRE
 *  (widened by the patch's reach), never from the columns
 *  a tile happens to deal — so the frame the seat opens
 *  on is the whole land's frame whether or not a tile
 *  deals matter, at the old frame's exact extent: a finer
 *  division must not move the camera's opening frame. */
function landFrame(tiles: TerritoryTile[]): { centre: { x: number; y: number }; radius: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of tiles) {
    const centre = tileCentreLattice(t.q, t.r);
    const cw = latticeToWorld(centre.i, centre.j);
    if (cw.x < minX) minX = cw.x; if (cw.x > maxX) maxX = cw.x;
    if (cw.y < minY) minY = cw.y; if (cw.y > maxY) maxY = cw.y;
  }
  const extentX = TILE_CENTRE_SPACING * (5 / 11);
  const extentY = extentX * SQRT3_2;
  const centre = { x: (minX + maxX) / 2 || 0, y: (minY + maxY) / 2 || 0 };
  const radius = Math.max((maxX - minX) / 2 + extentX, (maxY - minY) / 2 + extentY) || 30;
  return { centre, radius };
}

/** Generate the whole land from the served tiles. Pure: the
 *  same tiles in, the same land out, on any machine. */
export function generateLand(tiles: TerritoryTile[]): GenLand {
  const byAxial = new Map<string, TerritoryTile>();
  for (const t of tiles) byAxial.set(`${t.q},${t.r}`, t);
  const islandOf = islandMap(tiles);
  const cursedDealing = cursedRegionDealing(tiles);
  const genTiles: GenTile[] = [];
  const columns = new Map<string, GenColumn>();
  for (const t of tiles) {
    const gt = generateTile(t, byAxial, islandOf, cursedDealing);
    genTiles.push(gt);
    for (const col of gt.columns) {
      const k = `${col.i},${col.j}`, standing = columns.get(k);
      if (!standing || col.top > standing.top) columns.set(k, col);
    }
  }
  cliffClose((i, j) => columns.get(`${i},${j}`), columns.values());
  const { centre, radius } = landFrame(tiles);
  return { tiles: genTiles, byTileId: new Map(genTiles.map((g) => [g.tile.id, g])), columns, centre, radius };
}

/* ── DIRTY-COLUMN LAND UPDATES (smooth-running Build 1,
 *  2026-12-11, from the audit of Push 142) ──
 *  The audit's correctness defect: the seat's dirty check
 *  omitted a tile's shaped columns, founding flag, lake
 *  level and plane (z) — and its address — so a brick
 *  dug or placed, an erosion fall, a founding column, a
 *  lake change and a floating isle's move queued NO mesh
 *  rebuild and the land stood stale until some unrelated
 *  field changed, while still paying whole-land
 *  regeneration, a whole hit-mesh and whole figures and
 *  stills for the privilege. The fix is one key that
 *  names everything generation and the mesh read, and an
 *  update that regenerates only the changed tiles and
 *  the neighbours the change can reach, and names
 *  exactly the tiles whose
 *  emitted mesh can differ — the changed tile itself, a
 *  neighbour whose own generated columns moved (cliff
 *  closure, basin water), and a neighbour whose rim
 *  columns stand against a column whose top, bottom or
 *  existence moved (the shell rule's exposure and the
 *  slope's matter both read across that edge). A brick
 *  in a tile's interior therefore rebuilds one tile; a
 *  brick on the rim rebuilds that tile and the one
 *  neighbour it touches — never the 60 of 69 clean tiles
 *  the old chunk span gathered. */

/** Everything about a tile that generation or its mesh
 *  reads, as one comparable key: address and plane (a
 *  floating isle's move), curse, height and trays, rubble,
 *  element, building, the attunement pressing it (rounded
 *  — the skin dealing reads points in tenths of weight,
 *  and an unrounded key rebuilt a tile on every snapshot
 *  a company stood attuning), the mix ledger (rounded, as
 *  before), dark growth standing on it, founding, the
 *  lake level, and every shaped column's offset and
 *  stored bottom (a brick dug, placed, eroded or founded
 *  is exactly a change here). Bank, marks and placer are
 *  deliberately absent: the mesh never reads them, so
 *  their movement alone rebuilds nothing. */
export function tileStructKey(t: TerritoryTile, dark = false): string {
  const cols = t.columns?.length
    ? [...t.columns].sort((a, b) => a.i - b.i || a.j - b.j)
      .map((c) => `${c.i},${c.j}+${c.offset}.${c.eighths ?? 0}/${c.bottom ?? ""}${c.purified ? "p" : ""}`).join(",")
    : "";
  return `${t.q},${t.r}:${t.cursed}:${t.height ?? ""}:${t.traysSealed ?? ""}:${t.rubbleHeight ?? 0}:${t.element}:${t.building ?? ""}:${t.attuneElement ?? ""}:${t.attunePoints == null ? "" : Math.round(t.attunePoints)}:${t.mix ? `${Math.round(t.mix.sky)}/${Math.round(t.mix.stone)}/${Math.round(t.mix.tide)}/${Math.round(t.mix.root)}` : ""}:${dark ? "dark" : ""}:${t.founding ?? 0}:${t.waterLevel ?? 0}:${t.z ?? 0}:${cols}`;
}

/** Whether two generations of one tile emit different
 *  mesh matter: crown, water, seat, and every column's
 *  address, top, bottom, skin and rubble. */
function genTileDiffers(a: GenTile, b: GenTile): boolean {
  if (a.crown !== b.crown || a.waterTop !== b.waterTop || a.cx !== b.cx || a.cy !== b.cy) return true;
  if (a.tile.element !== b.tile.element || a.tile.building !== b.tile.building
    || !!a.tile.cursed !== !!b.tile.cursed || (a.tile.founding ?? 0) !== (b.tile.founding ?? 0)) return true;
  if (a.columns.length !== b.columns.length) return true;
  for (let k = 0; k < a.columns.length; k++) {
    const x = a.columns[k], y = b.columns[k];
    if (x.i !== y.i || x.j !== y.j || x.top !== y.top || x.bottom !== y.bottom
      || x.skin !== y.skin || x.rubble !== y.rubble) return true;
  }
  return false;
}

export interface LandUpdate {
  land: GenLand;
  /** Tiles whose columns were regenerated this update. */
  regeneratedIds: Set<number>;
  /** Tiles whose emitted mesh can differ and must rebuild
   *  (a tile no longer drawn is named too, so its standing
   *  mesh comes down). */
  meshDirtyIds: Set<number>;
  /** Columns of changed tiles whose top, bottom or
   *  existence moved — the dirty columns proper. */
  dirtyColumns: { tileId: number; i: number; j: number }[];
  /** Whether the whole land was regenerated (membership
   *  moved, or no standing land to update). */
  wholeGenerate: boolean;
}

/** Update a standing land to a fresh served record,
 *  regenerating only what the change can touch.
 *  `changedIds` names the tiles whose tileStructKey
 *  moved (the caller reckons it against the last keys).
 *  When clean-tile membership stands — no tile cursed or
 *  cleansed, none added, removed or moved to a new hex
 *  as clean ground — the island taper dealing stands
 *  with it. The changed tiles regenerate first; a
 *  neighbour regenerates only where the change can reach
 *  it: a dirty column standing against its rim (its
 *  cliff closure re-reads that top), or a crown, address,
 *  curse or founding change beside it (its basin water
 *  and coarse-grain root re-read the crowns). An interior
 *  brick therefore regenerates one tile of 289 columns,
 *  a rim brick two. Every column beyond those stands
 *  against tops that did not move. When membership
 *  itself moves the land regenerates whole — the taper
 *  re-deals — but the mesh-dirty set is still reckoned
 *  tile by tile from the emitted difference, so only
 *  tiles whose matter actually moved rebuild.
 *  `prev` is consumed: its column map is updated in
 *  place and handed to the new land (copying 20k entries
 *  cost more than the brick), and standing tiles wear
 *  the fresh record — do not read prev after the call. */
export function updateLand(prev: GenLand | null, tiles: TerritoryTile[], changedIds: Set<number>): LandUpdate {
  const byAxial = new Map<string, TerritoryTile>();
  const tileById = new Map<number, TerritoryTile>();
  for (const t of tiles) { byAxial.set(`${t.q},${t.r}`, t); tileById.set(t.id, t); }
  const prevByQR = new Map<string, GenTile>();
  if (prev) for (const g of prev.tiles) prevByQR.set(`${g.tile.q},${g.tile.r}`, g);

  // Membership: every tile's identity at its address,
  // curse included — the clean islands' taper and the
  // cursed regions' joined underside are both dealt from
  // membership, so a tile cursed or cleansed, added,
  // removed or moved re-deals whole. Anything else —
  // columns, founding, water, plane, height, element —
  // leaves both dealings standing and updates in place.
  let membershipStands = !!prev && prev.tiles.length === tiles.length;
  if (membershipStands && prev) {
    const prevSeat = new Map<number, string>();
    for (const g of prev.tiles) prevSeat.set(g.tile.id, `${g.tile.q},${g.tile.r}:${g.tile.cursed ? 1 : 0}`);
    for (const t of tiles) {
      if (prevSeat.get(t.id) !== `${t.q},${t.r}:${t.cursed ? 1 : 0}`) { membershipStands = false; break; }
    }
    // regenerating most of the land tile by tile costs
    // more than dealing it whole; the mesh-dirty reckoning
    // below is the same either way
    if (changedIds.size > tiles.length * 0.6) membershipStands = false;
  }

  const meshDirtyIds = new Set<number>();
  const dirtyColumns: { tileId: number; i: number; j: number }[] = [];

  if (!membershipStands || !prev) {
    const land = generateLand(tiles);
    if (!prev) {
      for (const gt of land.tiles) meshDirtyIds.add(gt.tile.id);
    } else {
      reckonMeshDirty(prev, land, changedIds, byAxial, prevByQR, meshDirtyIds, dirtyColumns, null);
    }
    return {
      land, regeneratedIds: new Set(tiles.map((t) => t.id)),
      meshDirtyIds, dirtyColumns, wholeGenerate: true,
    };
  }

  /* In place. The standing taper dealing, read back off
   * the standing tiles — membership stands, so it is the
   * dealing generateLand would deal again, exactly. */
  const islandOf = new Map<number, { centre: { i: number; j: number }; maxDist: number }>();
  for (const g of prev.tiles) if (!g.tile.cursed)
    islandOf.set(g.tile.id, { centre: g.islandCentre, maxDist: g.islandMaxDist });
  // the standing cursed underside, read back off the
  // standing columns — membership stands, so it is the
  // dealing generateLand would deal again, exactly
  const cursedDealing: CursedRegionDealing = { depthByColumn: new Map(), regionOf: new Map() };
  for (const g of prev.tiles) if (g.tile.cursed) {
    cursedDealing.regionOf.set(g.tile.id, { centre: g.islandCentre, maxDist: g.islandMaxDist, tileCount: 0 });
    for (const col of g.columns) cursedDealing.depthByColumn.set(`${col.i},${col.j}`, col.taperDepth);
  }

  const fresh = new Map<number, GenTile>();
  const freshCols = new Map<string, GenColumn>();
  const addFresh = (gt: GenTile) => {
    fresh.set(gt.tile.id, gt);
    for (const col of gt.columns) freshCols.set(`${col.i},${col.j}`, col);
  };
  // the column standing at an address after the change:
  // a regenerated tile's fresh column, else the standing
  // column — unless its tile regenerated and the column
  // is gone (a founding column unplaced), when the
  // address stands empty
  const colAt = (i: number, j: number): GenColumn | undefined => {
    const f = freshCols.get(`${i},${j}`);
    if (f) return f;
    const standing = prev.columns.get(`${i},${j}`);
    if (standing && fresh.has(standing.tileId)) return undefined;
    return standing;
  };

  // phase one: the changed tiles themselves
  for (const id of changedIds) {
    const t = tileById.get(id);
    if (t) addFresh(generateTile(t, byAxial, islandOf, cursedDealing));
  }
  for (const gt of fresh.values()) cliffClose(colAt, gt.columns);

  // which neighbours the change can reach
  const neighbourRegen = new Set<number>();
  let seatMovedAny = false;
  for (const id of changedIds) {
    const old = prev.byTileId.get(id), gt = fresh.get(id);
    const crownMoved = (old?.crown ?? null) !== (gt?.crown ?? null);
    const seatMoved = !old || !gt || old.tile.q !== gt.tile.q || old.tile.r !== gt.tile.r
      || !!old.tile.cursed !== !!gt.tile.cursed || (old.tile.founding ?? 0) !== (gt.tile.founding ?? 0);
    if (seatMoved) seatMovedAny = true;
    if (crownMoved || seatMoved) {
      for (const seat of [old?.tile, gt?.tile]) {
        if (!seat) continue;
        for (const [dq, dr] of AXIAL_DIRS) {
          const n = byAxial.get(`${seat.q + dq},${seat.r + dr}`);
          if (n && !fresh.has(n.id)) neighbourRegen.add(n.id);
          const nOld = prevByQR.get(`${seat.q + dq},${seat.r + dr}`);
          if (nOld && tileById.has(nOld.tile.id) && !fresh.has(nOld.tile.id)) neighbourRegen.add(nOld.tile.id);
        }
      }
    }
    // a dirty column against a neighbour's rim: that
    // neighbour's cliff closure re-reads the moved top
    const oldCols = new Map((old?.columns ?? []).map((c) => [`${c.i},${c.j}`, c]));
    const newCols = new Map((gt?.columns ?? []).map((c) => [`${c.i},${c.j}`, c]));
    for (const key of new Set([...oldCols.keys(), ...newCols.keys()])) {
      const a = oldCols.get(key), b = newCols.get(key);
      if (a && b && a.top === b.top && a.bottom === b.bottom) continue;
      const col = (b ?? a)!;
      for (const [di, dj] of AXIAL_DIRS) {
        // by ownership, not the column map: a rubble heap's
        // patch can stand over the neighbour's owned point
        // in the map, and that neighbour still re-closes
        const owner = columnOwnerQR(col.i + di, col.j + dj);
        const n = byAxial.get(`${owner.q},${owner.r}`);
        if (n && n.id !== id && !fresh.has(n.id)) neighbourRegen.add(n.id);
        const nOld = prevByQR.get(`${owner.q},${owner.r}`);
        if (nOld && nOld.tile.id !== id && !fresh.has(nOld.tile.id)
          && tileById.has(nOld.tile.id)) neighbourRegen.add(nOld.tile.id);
      }
    }
  }
  // phase two: those neighbours, and only those
  for (const id of neighbourRegen) {
    const t = tileById.get(id);
    if (t) addFresh(generateTile(t, byAxial, islandOf, cursedDealing));
  }
  for (const id of neighbourRegen) {
    const gt = fresh.get(id);
    if (gt) cliffClose(colAt, gt.columns);
  }

  // the mesh-dirty reckoning, before prev is consumed
  const landTiles = prev.tiles.map((g) => fresh.get(g.tile.id) ?? g);
  const land: GenLand = {
    tiles: landTiles,
    byTileId: new Map(landTiles.map((g) => [g.tile.id, g])),
    columns: prev.columns, centre: prev.centre, radius: prev.radius,
  };
  reckonMeshDirty(prev, land, changedIds, byAxial, prevByQR, meshDirtyIds, dirtyColumns, fresh);

  // consume prev: standing tiles wear the fresh record,
  // the column map takes the regenerated tiles' columns
  // (only entries a tile owns come out — a rubble heap's
  // patch can stand over a neighbour's owned point in
  // the map, and that column is not this tile's to remove)
  for (const g of landTiles) {
    if (!fresh.has(g.tile.id)) {
      const t = tileById.get(g.tile.id);
      if (t) g.tile = t;
    }
  }
  for (const id of fresh.keys()) {
    const old = prev.byTileId.get(id);
    if (old) for (const col of old.columns)
      if (land.columns.get(`${col.i},${col.j}`)?.tileId === id) land.columns.delete(`${col.i},${col.j}`);
  }
  for (const gt of fresh.values())
    for (const col of gt.columns) land.columns.set(`${col.i},${col.j}`, col);
  if (seatMovedAny) {
    const frame = landFrame(tiles);
    land.centre = frame.centre; land.radius = frame.radius;
  }
  return {
    land, regeneratedIds: new Set(fresh.keys()),
    meshDirtyIds, dirtyColumns, wholeGenerate: false,
  };
}

/** The mesh-dirty reckoning, from the emitted difference:
 *  the changed tiles themselves; any regenerated (or, on
 *  a whole generation, any) tile whose generated matter
 *  moved — a neighbour's cliff closure or basin, an
 *  island's re-dealt taper; a neighbour whose rim columns
 *  stand against a dirty column (the shell rule's
 *  exposure and the slope's matter read across that
 *  edge); and every neighbour of a crown, address, curse
 *  or founding change (the coarse grains' root and the
 *  basin read the crowns). `fresh` bounds the generated-
 *  difference scope in place: tiles that did not
 *  regenerate share their standing columns by
 *  construction and cannot differ. */
function reckonMeshDirty(
  prev: GenLand, land: GenLand, changedIds: Set<number>,
  byAxial: Map<string, TerritoryTile>, prevByQR: Map<string, GenTile>,
  meshDirtyIds: Set<number>, dirtyColumns: { tileId: number; i: number; j: number }[],
  fresh: Map<number, GenTile> | null,
) {
  for (const id of changedIds) if (land.byTileId.has(id) || prev.byTileId.has(id)) meshDirtyIds.add(id);
  const diffScope = fresh ? fresh.keys() : land.tiles.map((g) => g.tile.id);
  for (const id of diffScope) {
    const gt = land.byTileId.get(id);
    const old = prev.byTileId.get(id);
    if (gt && (!old || genTileDiffers(old, gt))) meshDirtyIds.add(id);
  }
  for (const id of changedIds) {
    const old = prev.byTileId.get(id), gt = land.byTileId.get(id);
    const oldCols = new Map((old?.columns ?? []).map((c) => [`${c.i},${c.j}`, c]));
    const newCols = new Map((gt?.columns ?? []).map((c) => [`${c.i},${c.j}`, c]));
    for (const key of new Set([...oldCols.keys(), ...newCols.keys()])) {
      const a = oldCols.get(key), b = newCols.get(key);
      if (a && b && a.top === b.top && a.bottom === b.bottom) continue;
      const col = (b ?? a)!;
      dirtyColumns.push({ tileId: id, i: col.i, j: col.j });
      for (const [di, dj] of AXIAL_DIRS) {
        const owner = columnOwnerQR(col.i + di, col.j + dj);
        const n = byAxial.get(`${owner.q},${owner.r}`);
        if (n && n.id !== id) meshDirtyIds.add(n.id);
        const nOld = prevByQR.get(`${owner.q},${owner.r}`);
        if (nOld && nOld.tile.id !== id) meshDirtyIds.add(nOld.tile.id);
      }
    }
    const crownMoved = (old?.crown ?? null) !== (gt?.crown ?? null);
    const seatMoved = !old || !gt || old.tile.q !== gt.tile.q || old.tile.r !== gt.tile.r
      || !!old.tile.cursed !== !!gt.tile.cursed || (old.tile.founding ?? 0) !== (gt.tile.founding ?? 0);
    if (crownMoved || seatMoved) {
      for (const seat of [old?.tile, gt?.tile]) {
        if (!seat) continue;
        for (const [dq, dr] of AXIAL_DIRS) {
          const n = byAxial.get(`${seat.q + dq},${seat.r + dr}`);
          if (n) meshDirtyIds.add(n.id);
          const nOld = prevByQR.get(`${seat.q + dq},${seat.r + dr}`);
          if (nOld) meshDirtyIds.add(nOld.tile.id);
        }
      }
    }
  }
}

/** The ground height (world z) a figure stands on at a
 *  fractional axial point. COLLISION LAW (2026-12-24):
 *  the reckoning reads every column near the point —
 *  neighbouring tiles' columns at a border, and every
 *  band standing at the same q,r (a floating island over
 *  ground) — not one rounded tile. With nearZ (the
 *  body's own height) it seats on the band the body is
 *  actually travelling in, so a figure under an island
 *  is not seated on its top; without, the highest
 *  surface at the point. */
export function seatTopNear(land: GenLand, q: number, r: number, nearZ?: number): number {
  const w = axialToWorld(q, r);
  const rq = Math.round(q), rr = Math.round(r);
  let minD = Infinity;
  const near: { d: number; top: number }[] = [];
  for (const g of land.tiles) {
    if (Math.abs(g.tile.q - rq) > 1 || Math.abs(g.tile.r - rr) > 1) continue;
    for (const c of g.columns) {
      const d = Math.hypot(c.x - w.x, c.y - w.y);
      if (d < minD) minD = d;
      near.push({ d, top: c.top });
    }
  }
  if (!near.length) return 0;
  const cands = near.filter((c) => c.d <= minD + LATTICE_S * 0.75);
  if (nearZ != null) {
    let best = cands[0], bd = Infinity;
    for (const c of cands) {
      const d = Math.abs(hexZ(c.top) - nearZ);
      if (d < bd) { bd = d; best = c; }
    }
    return hexZ(best.top);
  }
  return hexZ(Math.max(...cands.map((c) => c.top)));
}
export function seatTopAt(land: GenLand, q: number, r: number): number {
  return seatTopNear(land, q, r);
}

/** A deterministic dealing from a tile (grass tufts, trees):
 *  the same tile deals the same hand on every visit — the
 *  dealing idea the flat face's grass already keeps. */
export function tileDeal(t: TerritoryTile, salt: number): number {
  return tileDraw(t, 4, salt);
}
export { tileSeed };
