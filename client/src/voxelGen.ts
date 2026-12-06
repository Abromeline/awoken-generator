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
// to the attunement that raised the tile (Amendment 20).
//
// The grain is the studies' finer division (Amendment 5): 11
// prisms across a hex — a patch of 91 columns in a hex of
// radius 5 lattice steps, completed by the owned wedge ring
// (the border patch completion, Nigel 2026-12-06): every
// lattice point belongs to exactly one tile, its nearest
// centre, so a tile draws 121 columns and no crack runs
// along a border. One tile height level = 2 cubes of rise
// (design §1).
//
// THE CURSED LEAVE THE 3D VIEW (Nigel, 2026-12-06): in this
// version the seat draws no cursed tile at all — no columns,
// no discs, no crust. A cursed tile generates an empty patch:
// the record still names its ground (its crown is 0, and a
// figure the server stands on it seats at that height and
// hovers over the starfield), but no matter is dealt for it.
// On a land like Nigel's — 611 cursed of 680 tiles — that is
// nine-tenths of the old geometry gone, and the saving is
// what lets the fine grain carry from a greater distance
// (the detail-distance re-deal in VoxelLand3D). The 2D game
// never reads this module; its faces are untouched.

import type { TerritoryTile } from "./api";

/** The engine version rides in every seed (design §6): a
 *  recipe revision re-faces every land at once, so the version
 *  changes only by Nigel's word (open call 10). */
export const VOXEL_ENGINE_VERSION = 1;

/** The column lattice step — the studies' S at 11 across. */
export const LATTICE_S = 1.15 * (7 / 11);
const SQRT3_2 = Math.sqrt(3) / 2;
/** Hex patch radius in lattice steps: 3·5·6+1 = 91 columns. */
export const PATCH_RADIUS = 5;
/** One tile height level, in cubes. */
export const CUBES_PER_LEVEL = 2;
/** The one floor every column roots to (Nigel, 2026-12-06,
 *  over the see-through undersides): a single deep base, one
 *  cube below the deepest root the old shallow dealing could
 *  grow (−5), so no drawn column hangs in air — any step,
 *  however tall, is a closed cliff face down to the floor,
 *  and the island's underside is one surface, not a ragged
 *  set of plates ending at dealt depths. */
export const LAND_FLOOR = -6;

export type Skin =
  | "rock" | "rockFace" | "rockDark" | "wetrock" | "scree"
  | "dirt" | "grass" | "clay" | "skyrock" | "crust" | "darkgrowth" | "pad";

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
 *  centres (tied at distance 6, and the vertex points tied
 *  at 7) are given to one fixed side — the side the offset's
 *  determinant with the neighbour's direction favours — the
 *  same rule from every tile, so a tied point is claimed by
 *  exactly one of the two. A partition by construction: no
 *  point is drawn twice and none is orphaned. A tile's owned
 *  set is the 91 patch points plus the wedge its nearest-
 *  centre share adds: 24 points at distance 6, and the 6
 *  vertex points at distance 7 where three tiles' shares
 *  meet (the centre lattice's cell is a hexagon whose
 *  corners reach one step past the patch's rim); the six
 *  corner points at distance 6 belong to the neighbour they
 *  lean toward, and each distance-7 vertex is tied between
 *  two centres and falls to the determinant's side. The
 *  owned set's flat sides face the neighbour bearings and
 *  its corners stand toward the junctions — the same
 *  orientation the columns themselves obey (prism corners at
 *  30°+60k°, radius S/√3) — and the boundary two tiles share
 *  is a full run of shared column edges, not one pair.
 *  The rule reads only the offset, so every tile owns the
 *  same 121-point shape, and a column is drawn exactly when
 *  its owner tile is drawn — a clean tile bordering ground
 *  that is not drawn keeps its full completed patch, apron
 *  and all, and points owned by an undrawn tile stay undrawn.
 *  Ownership changes no existing column: tops are the tile's
 *  crown and skins read global lattice indices, so the 91
 *  columns a tile always had generate identically, and the
 *  30 wedge columns are pure additions. */
export const OWNED_OFFSETS: { di: number; dj: number; dist: number }[] = (() => {
  const step = 2 * PATCH_RADIUS + 1; // centre spacing, in lattice steps
  const owns = (di: number, dj: number): boolean => {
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
  };
  const out: { di: number; dj: number; dist: number }[] = [];
  for (let di = -(PATCH_RADIUS + 2); di <= PATCH_RADIUS + 2; di++) {
    for (let dj = -(PATCH_RADIUS + 2); dj <= PATCH_RADIUS + 2; dj++) {
      const d = hexDist(di, dj);
      if (d <= PATCH_RADIUS + 2 && owns(di, dj)) out.push({ di, dj, dist: d });
    }
  }
  return out;
})();

/* ── the generated land ─────────────────────────────────── */
export interface GenColumn {
  /** Lattice axial address (global — neighbours share edges). */
  i: number; j: number;
  x: number; y: number;
  /** Top and bottom cube levels (world z of the top face = top). */
  top: number; bottom: number;
  skin: Skin;
  tileId: number;
  /** Distance from the tile centre, in steps (0 centre, 5 the
   *  patch rim, 6–7 the owned wedge beyond it). */
  dist: number;
  /** CUT AND LEVITATE (2026-12-06): the rubble stretch of
   *  this column's top, in cubes — settled rock a thrown peak
   *  left on this hex, counted in `top` and worn as scree.
   *  Zero on every column no peak has ever landed on. */
  rubble: number;
}
export interface GenTile {
  tile: TerritoryTile;
  cx: number; cy: number;
  /** The tile's crown level in cubes (its height, counted). */
  crown: number;
  /** Settled water surface for a basin tile, else null. */
  waterTop: number | null;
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
  return Math.max(0, Math.min(6, h)) * CUBES_PER_LEVEL;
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
function columnSkin(t: TerritoryTile, salt: number): Skin {
  if (t.cursed) return "crust";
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

/** Generate the whole land from the served tiles. Pure: the
 *  same tiles in, the same land out, on any machine. */
export function generateLand(tiles: TerritoryTile[]): GenLand {
  const byAxial = new Map<string, TerritoryTile>();
  for (const t of tiles) byAxial.set(`${t.q},${t.r}`, t);
  const genTiles: GenTile[] = [];
  const columns = new Map<string, GenColumn>();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (const t of tiles) {
    const crown = crownOf(t);
    const centre = tileCentreLattice(t.q, t.r);
    const cw = latticeToWorld(centre.i, centre.j);
    // The land's bounds are counted from every tile's CENTRE
    // (widened by the patch's reach below), never from the
    // columns a tile happens to deal — so the frame the seat
    // opens on is the whole land's frame whether or not a
    // tile deals matter, exactly as it was when every tile
    // dealt its 91 (the patch's extreme columns stood at
    // ±PATCH_RADIUS steps from the centre, on both axes; the
    // owned wedge reaches a step or two past that, and the
    // frame's measure is unchanged, as the border patch
    // completion left it).
    if (cw.x < minX) minX = cw.x; if (cw.x > maxX) maxX = cw.x;
    if (cw.y < minY) minY = cw.y; if (cw.y > maxY) maxY = cw.y;
    const cursed = !!t.cursed;
    if (cursed && (t.rubbleHeight ?? 0) <= 0) {
      // No columns, no crust, no disc (Nigel, 2026-12-06):
      // the tile is a place in the record, not a thing drawn.
      genTiles.push({ tile: t, cx: cw.x, cy: cw.y, crown, waterTop: null, columns: [] });
      continue;
    }
    if (cursed) {
      // CUT AND LEVITATE (2026-12-06): cursed ground that a
      // thrown peak landed on deals its rubble and nothing
      // else — a scree mound standing on the one floor, drawn
      // because the rock is real terrain now (Amendment 19),
      // though the curse beneath it still draws nothing.
      const cols: GenColumn[] = [];
      for (const off of PATCH_OFFSETS) {
        const i = centre.i + off.di, j = centre.j + off.dj;
        const w = latticeToWorld(i, j);
        const rubble = rubbleCubesAt(t, off.dist);
        const col: GenColumn = {
          i, j, x: w.x, y: w.y, top: rubble, bottom: LAND_FLOOR,
          skin: "scree",
          tileId: t.id, dist: off.dist, rubble,
        };
        cols.push(col);
        columns.set(`${i},${j}`, col);
      }
      genTiles.push({ tile: t, cx: cw.x, cy: cw.y, crown, waterTop: null, columns: cols });
      continue;
    }
    const pad = !!t.building;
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
      const top = crown + rubble;
      // The underside: every column roots to the one floor
      // (LAND_FLOOR) — no dealt shallow depths, no hanging
      // undersides (Nigel, 2026-12-06). The chunk builder's
      // shell rule skips the buried stretch wherever a
      // neighbour covers it, so the deep root costs faces
      // only where a face is actually exposed: at steps, at
      // the land's rim, and across the sky over cursed tiles.
      const bottom = LAND_FLOOR;
      const col: GenColumn = {
        i, j, x: w.x, y: w.y, top, bottom,
        skin: columnSkin(t, i * 131 + j * 17),
        tileId: t.id, dist: off.dist, rubble,
      };
      cols.push(col);
      columns.set(`${i},${j}`, col);
    }
    // Water (design §3 layer 5, first form): a tide hex that
    // sits in a dip — its crown no higher than every
    // neighbour's — holds water over its low columns.
    let waterTop: number | null = null;
    if (!cursed && t.element === "tide") {
      const present = nCrowns.filter((c): c is number => c !== null);
      if (present.length > 0 && crown <= Math.min(...present)) waterTop = crown + 0.4;
    }
    genTiles.push({ tile: t, cx: cw.x, cy: cw.y, crown, waterTop, columns: cols });
  }

  const extentX = PATCH_RADIUS * LATTICE_S;
  const extentY = PATCH_RADIUS * LATTICE_S * SQRT3_2;
  const centre = { x: (minX + maxX) / 2 || 0, y: (minY + maxY) / 2 || 0 };
  const radius = Math.max((maxX - minX) / 2 + extentX, (maxY - minY) / 2 + extentY) || 30;
  return { tiles: genTiles, byTileId: new Map(genTiles.map((g) => [g.tile.id, g])), columns, centre, radius };
}

/** The ground height a figure stands on at a fractional axial
 *  point: the top of the column nearest the point. */
export function seatTopAt(land: GenLand, q: number, r: number): number {
  const w = axialToWorld(q, r);
  const t = land.tiles.find((g) => g.tile.q === Math.round(q) && g.tile.r === Math.round(r))
    ?? land.tiles.reduce<GenTile | null>((best, g) => {
      const d = (g.cx - w.x) ** 2 + (g.cy - w.y) ** 2;
      return !best || d < (best.cx - w.x) ** 2 + (best.cy - w.y) ** 2 ? g : best;
    }, null);
  if (!t) return 0;
  let best: GenColumn | null = null, bd = Infinity;
  for (const c of t.columns) {
    const d = (c.x - w.x) ** 2 + (c.y - w.y) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best ? best.top : t.crown;
}

/** A deterministic dealing from a tile (grass tufts, trees):
 *  the same tile deals the same hand on every visit — the
 *  dealing idea the flat face's grass already keeps. */
export function tileDeal(t: TerritoryTile, salt: number): number {
  return tileDraw(t, 4, salt);
}
export { tileSeed };
