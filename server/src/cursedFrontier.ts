// CURSED FRONTIER RINGS (Nigel, 2026-12-15): "bring back
// cursed land by generating procedural map of cursed hex
// tiles of mountains plains and river valleys expanding
// territory rings out from any purified territory."
//
// The relief is ONE noise field over the whole land's
// global small-hex column lattice — never dealt tile by
// tile, never locked column to column — so a mountain
// range, a plain and a river valley run across territory
// borders unbroken, and the same column always stands at
// the same height on every visit (deterministic seed from
// the land's own key). The field is read at generation
// time and STORED as the tile's column offsets
// (territory_column_state, the same difference list clean
// shaping uses): the small red hexes the seat draws read
// real stored columns, and purifying a frontier tile
// reveals exactly the relief that stood cursed — the rows
// persist through the break, they are the land.
//
// Keeper measures, flagged for Nigel's play:
//  - relief amplitude -4..+5 hexes over the crown (Nigel,
//    2026-12-16: "a lot more variation to the tops of the
//    tile map procedural generations. include more height
//    differences" — was -2..+3 with ~58% of columns flat
//    at the crown; the taller dealing stands ~39% flat,
//    measured in scripts/drive-cursed-underside-tops.mjs).
//    The field's own neighbour step stays inside erosion's
//    law (max 3, measured over whole fields, not sampled
//    tiles): height is bought with width, so a purified
//    peak stands on its own slopes and never instantly
//    sheds. The one border the field cannot slope into is
//    original clean ground that was never frontier relief
//    (flat or a hand's shaping): columns dealt against it
//    are shore-capped at +3, erosion's own step, so the
//    first purified ring reveals relief that stands.
//    Against purified frontier ground no cap is needed —
//    that ground's edge columns are this same field.
//  - thickness mirrors height: a column raised +n carries
//    bottom_offset n (one block on top, one underneath,
//    the approved underside's law); valley columns carry
//    no extra bottom. The underside mirror's step between
//    generated neighbours is the top's own step, likewise
//    inside the law; the shore cap bounds it against flat
//    clean ground too.
//  - existing dealt relief is NEVER reshaped: tiles
//    stamped frontier_relief 1 keep their stored columns
//    exactly (generation passes stamped ground by, as
//    before), and the seed stays pinned to the v1 string
//    so the taller dealing grows out of the same
//    mountains the v1 tiles already stand with — a newly
//    dealt tile beside a v1 tile steps at most 4 in the
//    rarest columns (measured ~0.002% of border pairs;
//    that one brick would shed sideways under erosion
//    once both sides stand purified, the law working,
//    flagged for Nigel).
//  - brick census: NO brick entities are minted while the
//    ground stands cursed. The standing law seeds a clean
//    tile's visible shell (surface + two side + placed
//    bottoms) as entities on its first passive tick / dig
//    (ensureTileBricks), reading these very offsets — so a
//    purified frontier tile's census accounts its relief
//    bricks exactly, and cursed matter never enters any
//    purse: digging it later moves the real brick, as
//    everywhere. Minting 867 shell entities per cursed
//    tile up front would be the write flood Push 148
//    cured, for ground nobody can work yet.
//  - valley floors are dealt tide element (the river's
//    own ground) but NO standing water is minted on cursed
//    land: water_level is the clean lake law (rim-held,
//    pool-raising) and stays clean-only. On purify a tide
//    valley tile draws the seat's basin water by the
//    standing rule. Named cut, flagged.

import { sqlite } from "./store.js";

/** Rings of cursed frontier kept beyond purified ground.
 *  Nigel, 2026-12-15, superseding his 2026-10-20 five:
 *  "I only want a rim of two cursed tiles to be seen. And
 *  the rest would generate or 'unlock' as more land is
 *  purified." Two rings are generated and seen; beyond
 *  the rim nothing is minted and standing cursed ground
 *  is not served (frontierVisibleTiles) until purifying
 *  advances the rim over it — then it unlocks, and the
 *  next ring generates beyond it. */
export const FRONTIER_DEPTH = 2;
/** Tiles one purify/claim event may mint or relieve. A
 *  purify normally owes only the new outer segment; the
 *  cap binds the first event on an old land, whose whole
 *  frontier is owed relief — the tick below finishes it
 *  in bounded steps instead of one write flood. */
export const FRONTIER_EVENT_CAP = 48;
/** Tiles one master-clock tick may mint or relieve, per
 *  land. The tick (60 s) is the ONLY road that heals a
 *  frontier nobody is purifying toward — a map READ never
 *  mints (the Mistress Mae fault: unbounded minting riding
 *  getTerritory). At 16 a minute an old land's whole
 *  frontier stands relieved within the hour, grouped in
 *  one transaction per land per tick. */
export const FRONTIER_TICK_CAP = 16;
/** The relief generation's version, stamped on the tile
 *  (frontier_relief). 0 = never generated (old flat curse,
 *  or player-shaped ground the generator must not touch). */
export const FRONTIER_RELIEF_VERSION = 2;
/** Relief amplitude over the crown, whole hexes (Nigel,
 *  2026-12-16, taller tops). Keeper measures. */
export const FRONTIER_RELIEF_MIN = -4;
export const FRONTIER_RELIEF_MAX = 5;
/** The shore cap: a column dealt against original clean
 *  ground (never frontier relief) stands at most this
 *  high — erosion's step (PASSIVE.erosionOver = 3) — so
 *  revealed relief never instantly sheds against flat
 *  ground. Keeper measure. */
export const FRONTIER_SHORE_CAP = 3;

const COLUMN_LATTICE_STEP = 17;
const AXIAL_DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const hexDist = (dq: number, dr: number) =>
  (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;

/** The seen rim (Nigel, 2026-12-15): clean ground always
 *  stands; cursed ground-plane tiles are served only
 *  within FRONTIER_DEPTH rings of purified ground.
 *  Standing cursed tiles beyond the rim (an old land's
 *  far curse) stay in the record untouched and unlock —
 *  served again, relief and all — as purifying advances
 *  the rim over them. A land with no purified ground yet
 *  (the first seed, all cursed) serves whole: the rim is
 *  reckoned from purified ground, and there is none to
 *  reckon from. Pure read; writes nothing. */
export function frontierVisibleTiles<T extends { q: number; r: number; cursed: number; z?: number | null }>(
  tiles: T[],
): T[] {
  const clean = tiles.filter((t) => !t.cursed);
  if (!clean.length) return tiles;
  return tiles.filter((t) => {
    if (!t.cursed || (t.z ?? 0) !== 0) return true;
    return clean.some((c) => hexDist(t.q - c.q, t.r - c.r) <= FRONTIER_DEPTH);
  });
}

/** The owned-column offsets of one tile: the client's
 *  voxelGen partition rule in exact integer arithmetic
 *  (nearest centre wins, ties to one fixed determinant
 *  side) — the same 289 columns actions.ts deals, restated
 *  here so this module stands alone. A column belongs to
 *  exactly one tile; the field beneath is global. */
const OWNED_OFFSETS: { di: number; dj: number }[] = (() => {
  const owns = (di: number, dj: number) => {
    const d0 = hexDist(di, dj);
    for (const [dq, dr] of AXIAL_DIRS) {
      const dn = hexDist(di - COLUMN_LATTICE_STEP * dq, dj - COLUMN_LATTICE_STEP * dr);
      if (dn < d0) return false;
      if (dn === d0 && dq * dj - dr * di <= 0) return false;
    }
    return true;
  };
  const out: { di: number; dj: number }[] = [];
  for (let di = -COLUMN_LATTICE_STEP; di <= COLUMN_LATTICE_STEP; di++)
    for (let dj = -COLUMN_LATTICE_STEP; dj <= COLUMN_LATTICE_STEP; dj++)
      if (owns(di, dj)) out.push({ di, dj });
  return out;
})();

/* ── the field ─────────────────────────────────────────── */

/** A land's seed: its own key, hashed. The same land deals
 *  the same mountains forever; two lands never share a
 *  face. */
export function frontierSeedFor(ownerKey: string): number {
  let h = 2166136261;
  // Pinned to v1 forever: the v2 taller dealing must grow
  // out of the same mountains v1 tiles already stand with,
  // or every new ring would cliff against the standing
  // rim. The stamp version moves; the seed does not.
  const s = `cursed-frontier-v1:${ownerKey}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function hash2(seed: number, x: number, y: number): number {
  let h = (seed ^ 0x9e3779b9) | 0;
  h = Math.imul(h ^ (x | 0), 0x85ebca6b);
  h = Math.imul(h ^ (y | 0), 0xc2b2ae35);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
function valueNoise(seed: number, x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const a = hash2(seed, xi, yi), b = hash2(seed, xi + 1, yi);
  const c = hash2(seed, xi, yi + 1), d = hash2(seed, xi + 1, yi + 1);
  const u = smooth(xf), v = smooth(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(seed: number, x: number, y: number): number {
  return 0.55 * valueNoise(seed, x, y)
    + 0.30 * valueNoise(seed ^ 0x1234, x * 2.03, y * 2.03)
    + 0.15 * valueNoise(seed ^ 0x5678, x * 4.1, y * 4.1);
}

/** The field's three voices at one global column, before
 *  quantising: how mountainous, how deep in a river
 *  channel, and the plain's own gentle undulation. Scales
 *  are in columns: a massif spans ~46 columns (~2.7
 *  territories), a river system ~58 — features cross
 *  borders whole, spread across the territory, never
 *  locked column to column. */
function fieldAt(seed: number, i: number, j: number) {
  const x = i + j / 2, y = (Math.sqrt(3) / 2) * j;
  const massif = fbm(seed, x / 46, y / 46);
  const ridge = 1 - Math.abs(2 * fbm(seed ^ 0xabcd, x / 34, y / 34) - 1);
  const channel = Math.abs(fbm(seed ^ 0x77aa, x / 58, y / 58) - 0.5) * 2;
  const mountain = Math.max(0, (massif - 0.44) / 0.56);
  const valley = Math.max(0, 1 - channel / 0.13);
  const plain = fbm(seed ^ 0x3333, x / 22, y / 22);
  // The taller dealing's two new voices (2026-12-16):
  // rolling hills at ~14-column grain so the plains
  // themselves rise and fall a hex or two across a
  // territory, and a broad ~90-column swell so whole
  // stretches of frontier stand high country or low
  // country. Both are gentle enough that the neighbour
  // step stays inside erosion's law (drive-measured).
  const hills = fbm(seed ^ 0x9e37, x / 18, y / 18);
  const broad = fbm(seed ^ 0x2468, x / 90, y / 90);
  return { mountain, ridge, valley, plain, hills, broad };
}

/** One column's relief: whole hexes over the tile crown,
 *  -4 (river floor) .. +5 (peak), rolling hills and
 *  broad high/low country between — never one flat
 *  plain dealt across a whole territory.
 *  Pure in the land's seed and the column's global
 *  address — continuity across every border by
 *  construction, and idempotent forever. */
export function frontierReliefAt(seed: number, i: number, j: number): number {
  const { mountain, ridge, valley, plain, hills, broad } = fieldAt(seed, i, j);
  let h = Math.pow(mountain, 1.2) * 8.6 * (0.45 + 0.55 * ridge);
  h -= Math.pow(valley, 1.5) * 4.6 * (1 - mountain * 0.5);
  h += (hills - 0.5) * 1.5 * (1 - mountain * 0.5) * (1 - valley * 0.5);
  h += (plain - 0.5) * 1.1;
  h += (broad - 0.5) * 1.2;
  return Math.max(FRONTIER_RELIEF_MIN, Math.min(FRONTIER_RELIEF_MAX, Math.round(h)));
}

/** A frontier tile's element, read off the same field at
 *  its centre — deterministic where the old frontier drew
 *  at random: stone under the mountains, tide in the
 *  river valleys, root/sky/neutral across the plains. */
export function frontierElementAt(seed: number, q: number, r: number): string {
  const ci = COLUMN_LATTICE_STEP * q, cj = COLUMN_LATTICE_STEP * r;
  const { mountain, valley, plain } = fieldAt(seed, ci, cj);
  if (valley > 0.55) return "tide";
  if (mountain > 0.35) return "stone";
  if (plain > 0.62) return "sky";
  if (plain < 0.38) return "neutral";
  return "root";
}

/** The tile address owning a lattice column — the owned
 *  partition inverted (voxelGen columnOwnerQR's rule,
 *  restated so this module stands alone). */
function columnOwnerQR(i: number, j: number): { q: number; r: number } {
  const owns = (di: number, dj: number) => {
    const d0 = hexDist(di, dj);
    for (const [dq, dr] of AXIAL_DIRS) {
      const dn = hexDist(di - COLUMN_LATTICE_STEP * dq, dj - COLUMN_LATTICE_STEP * dr);
      if (dn < d0) return false;
      if (dn === d0 && dq * dj - dr * di <= 0) return false;
    }
    return true;
  };
  const q0 = Math.floor(i / COLUMN_LATTICE_STEP), r0 = Math.floor(j / COLUMN_LATTICE_STEP);
  for (let q = q0 - 1; q <= q0 + 1; q++)
    for (let r = r0 - 1; r <= r0 + 1; r++)
      if (owns(i - COLUMN_LATTICE_STEP * q, j - COLUMN_LATTICE_STEP * r)) return { q, r };
  return { q: q0, r: r0 };
}

/** The stored difference list for one tile: every owned
 *  column the field lifts or carves. Plains columns stand
 *  at the crown and store nothing — the list is the
 *  relief, not the whole 289. */
export function frontierColumnsFor(
  seed: number, q: number, r: number,
  shoreKeys?: ReadonlySet<string>,
): { i: number; j: number; offset: number; bottom: number }[] {
  const out: { i: number; j: number; offset: number; bottom: number }[] = [];
  for (const o of OWNED_OFFSETS) {
    const i = COLUMN_LATTICE_STEP * q + o.di;
    const j = COLUMN_LATTICE_STEP * r + o.dj;
    let offset = frontierReliefAt(seed, i, j);
    // THE SHORE CAP: against original clean ground the
    // field cannot slope in from the other side, so the
    // border column itself stands within erosion's step
    // of flat ground; one column in, the field's own
    // slope law takes over again.
    if (offset > FRONTIER_SHORE_CAP && shoreKeys?.size) {
      for (const [di, dj] of AXIAL_DIRS) {
        const owner = columnOwnerQR(i + di, j + dj);
        if (shoreKeys.has(`${owner.q},${owner.r}`)) { offset = FRONTIER_SHORE_CAP; break; }
      }
    }
    if (offset !== 0) out.push({ i, j, offset, bottom: Math.max(0, offset) });
  }
  return out;
}

/** The shore: ground-plane clean hexes that were never
 *  frontier relief — the border the shore cap guards.
 *  Purified frontier ground (frontier_relief > 0) is the
 *  field's own and needs no cap. */
function shoreKeysOf(tiles: { q: number; r: number; cursed: number; z?: number | null; frontierRelief?: number }[]): Set<string> {
  const out = new Set<string>();
  for (const t of tiles)
    if (!t.cursed && (t.z ?? 0) === 0 && !(t.frontierRelief && t.frontierRelief > 0))
      out.add(`${t.q},${t.r}`);
  return out;
}

/** Stamp one freshly minted cursed tile with its relief —
 *  the Table's hole-fill road (one-map law: a cursed tile
 *  minted on either ground stands with the same mountains
 *  at home). Grouped inserts, one transaction. */
export function stampFrontierRelief(ownerKey: string, tileId: number, q: number, r: number): number {
  const seed = frontierSeedFor(ownerKey);
  const shore = shoreKeysOf(sqlite.prepare(
    `SELECT q, r, cursed, z, frontier_relief AS frontierRelief
     FROM territory_tiles WHERE owner_key = ?`,
  ).all(ownerKey) as { q: number; r: number; cursed: number; z: number; frontierRelief: number }[]);
  const cols = frontierColumnsFor(seed, q, r, shore);
  sqlite.transaction(() => {
    sqlite.prepare("UPDATE territory_tiles SET frontier_relief = ? WHERE id = ?")
      .run(FRONTIER_RELIEF_VERSION, tileId);
    const CHUNK = 200;
    for (let s = 0; s < cols.length; s += CHUNK) {
      const chunk = cols.slice(s, s + CHUNK);
      const values = chunk.map(() => "(?, ?, ?, ?, ?, 0, 0, 0, 0, NULL, NULL, ?, NULL, NULL, 1)").join(", ");
      sqlite.prepare(
        `INSERT INTO territory_column_state
           (owner_key, tile_id, col_i, col_j, offset_cubes,
            bank_root, bank_tide, bank_sky, bank_stone,
            terraform_mark, terraform_order, bottom_offset,
            placer_power, placer_awakened_id, rim_spread)
         VALUES ${values}
         ON CONFLICT (owner_key, tile_id, col_i, col_j) DO NOTHING`,
      ).run(...chunk.flatMap((c) => [ownerKey, tileId, c.i, c.j, c.offset, c.bottom]));
    }
  })();
  return cols.length;
}

/* ── generation ────────────────────────────────────────── */

export interface FrontierGeneration {
  /** New cursed tiles minted this call. */
  minted: number;
  /** Standing cursed tiles given their relief this call. */
  relieved: number;
  /** Column rows written. */
  columnRows: number;
  /** Write statements run (grouped; the write-load proof). */
  statements: number;
  /** Work still owed after this call (cap left it for the
   *  next event/tick — never silently dropped). */
  owed: number;
}

type TileRow = {
  id: number; q: number; r: number; cursed: number; z: number;
  frontierRelief: number; rubbleHeight: number; founding: number; buildStage: number;
};

/**
 * Bring the frontier to its law, bounded: every hex within
 * FRONTIER_DEPTH rings of purified ground either stands
 * cursed with its relief, or is owed. Missing hexes are
 * minted cursed (never inside a beacon's ring — the caller
 * names the excluded ground, as the old frontier law
 * held); standing cursed hexes that were never generated
 * and never shaped by a hand (no column rows, no rubble,
 * no founding/building) are given their relief in place.
 * Player-shaped and clean ground is never touched: a tile
 * with any stored column row is the player's work and the
 * generator passes it by forever.
 *
 * `centres` bounds the work to the rings around named
 * purified hexes (a purify/claim event); null walks the
 * whole purified rim (the master-clock tick). Either way
 * at most `capTiles` tiles are minted/relieved, nearest
 * the clean ground first, all in ONE transaction with
 * grouped inserts — and the call is idempotent: ground
 * already at the law is owed nothing and writes nothing.
 */
export function generateCursedFrontier(
  ownerKey: string,
  opts: {
    centres: { q: number; r: number }[] | null;
    capTiles: number;
    curseHpForRing: (ring: number) => number;
    excluded?: Set<string>;
    nowMs?: number;
  },
): FrontierGeneration {
  const none: FrontierGeneration = { minted: 0, relieved: 0, columnRows: 0, statements: 0, owed: 0 };
  const tiles = sqlite.prepare(
    `SELECT id, q, r, cursed, z, frontier_relief AS frontierRelief,
       rubble_height AS rubbleHeight, founding, build_stage AS buildStage
     FROM territory_tiles WHERE owner_key = ?`,
  ).all(ownerKey) as TileRow[];
  if (!tiles.length) return none;
  const clean = tiles.filter((t) => !t.cursed);
  const centres = opts.centres ?? clean.map((t) => ({ q: t.q, r: t.r }));
  if (!centres.length) return none;
  // Distance to the nearest centre / clean hex — the work
  // is dealt ring by ring outward, so a cap always leaves
  // the FARTHEST ground owed, never a hole at the doorstep.
  const distTo = (q: number, r: number) => {
    let best = Infinity;
    for (const c of centres) best = Math.min(best, hexDist(q - c.q, r - c.r));
    return best;
  };
  const standing = new Map<string, TileRow[]>();
  for (const t of tiles) {
    const key = `${t.q},${t.r}`;
    const list = standing.get(key) ?? [];
    list.push(t); standing.set(key, list);
  }
  // Tiles a hand has shaped: any stored column row. One
  // grouped read for the whole land.
  const shaped = new Set<number>(
    (sqlite.prepare(
      "SELECT tile_id AS tileId FROM territory_column_state WHERE owner_key = ? GROUP BY tile_id",
    ).all(ownerKey) as { tileId: number }[]).map((r) => r.tileId),
  );

  type Work = { q: number; r: number; dist: number; tile: TileRow | null };
  const work: Work[] = [];
  const seenHex = new Set<string>();
  for (const c of centres) {
    for (let dq = -FRONTIER_DEPTH; dq <= FRONTIER_DEPTH; dq++) {
      const drLo = Math.max(-FRONTIER_DEPTH, -dq - FRONTIER_DEPTH);
      const drHi = Math.min(FRONTIER_DEPTH, -dq + FRONTIER_DEPTH);
      for (let dr = drLo; dr <= drHi; dr++) {
        const q = c.q + dq, r = c.r + dr, key = `${q},${r}`;
        if (seenHex.has(key)) continue;
        seenHex.add(key);
        const here = standing.get(key);
        if (!here) {
          // Missing ground owed to the frontier — unless a
          // beacon's ring holds it (never minted cursed).
          if (!opts.excluded?.has(key))
            work.push({ q, r, dist: distTo(q, r), tile: null });
          continue;
        }
        for (const t of here) {
          if (!t.cursed || t.z !== 0) continue;
          if (t.frontierRelief >= FRONTIER_RELIEF_VERSION) continue; // already generated whole
          // A partially spread rim territory (relief 1, Nigel
          // 2026-12-24) is the generation line mid-crossing:
          // completing it fills only its unspread columns
          // (grouped inserts conflict-do-nothing), never
          // reshaping the columns already spread.
          if (t.frontierRelief !== 1 && shaped.has(t.id)) continue; // a hand's work — never touched
          if (t.rubbleHeight > 0 || t.founding || t.buildStage !== 0) continue;
          work.push({ q, r, dist: distTo(q, r), tile: t });
        }
      }
    }
  }
  if (!work.length) return none;
  work.sort((a, b) => a.dist - b.dist || a.q - b.q || a.r - b.r);
  const batch = work.slice(0, Math.max(0, opts.capTiles));
  const owed = work.length - batch.length;
  if (!batch.length) return { ...none, owed };

  const seed = frontierSeedFor(ownerKey);
  const now = opts.nowMs ?? Date.now();
  let minted = 0, relieved = 0, columnRows = 0, statements = 0;
  const insertTile = sqlite.prepare(
    `INSERT INTO territory_tiles
       (owner_key, q, r, element, cursed, spark, building, created_at,
        last_passive_at, curse_hp, curse_max_hp, frontier_relief)
     VALUES (?, ?, ?, ?, 1, 0, NULL, ?, ?, ?, ?, ?)`,
  );
  const stampTile = sqlite.prepare(
    "UPDATE territory_tiles SET frontier_relief = ? WHERE id = ?",
  );
  // Grouped column inserts: one statement per chunk of
  // rows, not one per column (Push 148's write law).
  const pendingRows: (string | number)[][] = [];
  const flushRows = () => {
    const CHUNK = 200;
    for (let s = 0; s < pendingRows.length; s += CHUNK) {
      const chunk = pendingRows.slice(s, s + CHUNK);
      const values = chunk.map(() => "(?, ?, ?, ?, ?, 0, 0, 0, 0, NULL, NULL, ?, NULL, NULL, 1)").join(", ");
      sqlite.prepare(
        `INSERT INTO territory_column_state
           (owner_key, tile_id, col_i, col_j, offset_cubes,
            bank_root, bank_tide, bank_sky, bank_stone,
            terraform_mark, terraform_order, bottom_offset,
            placer_power, placer_awakened_id, rim_spread)
         VALUES ${values}
         ON CONFLICT (owner_key, tile_id, col_i, col_j) DO NOTHING`,
      ).run(...chunk.flat());
      statements++;
    }
    pendingRows.length = 0;
  };
  const shore = shoreKeysOf(tiles);
  const queueColumns = (tileId: number, q: number, r: number) => {
    for (const c of frontierColumnsFor(seed, q, r, shore)) {
      pendingRows.push([ownerKey, tileId, c.i, c.j, c.offset, c.bottom]);
      columnRows++;
    }
  };

  sqlite.transaction(() => {
    for (const w of batch) {
      if (w.tile) {
        queueColumns(w.tile.id, w.q, w.r);
        stampTile.run(FRONTIER_RELIEF_VERSION, w.tile.id);
        statements++;
        relieved++;
      } else {
        const ring = hexDist(w.q, w.r);
        const hp = opts.curseHpForRing(ring);
        const info: any = insertTile.run(
          ownerKey, w.q, w.r, frontierElementAt(seed, w.q, w.r),
          now, now, hp, hp, FRONTIER_RELIEF_VERSION,
        );
        statements++;
        queueColumns(Number(info.lastInsertRowid), w.q, w.r);
        minted++;
      }
    }
    flushRows();
  })();
  return { minted, relieved, columnRows, statements, owed };
}

/* ── cursed rim spread ───────────────────────────────────
 * CURSED RIM SPREAD (Nigel, 2026-12-24): "as columns lands
 * are purified corresponding cursed tiles should spread"
 * at the rim — simply put, one purified column spreads
 * one new cursed column past the generation line. The
 * line advances column by column into the next territory
 * (frontier_relief 1 while it crosses, its spread columns
 * rim_spread 1 with the field's own relief; unspread
 * columns are not ground yet), edge nearest the homeland
 * first, then on into the territory beyond. It never
 * overwrites purified ground or a beacon's ring (the
 * caller names the excluded ground), and a partially
 * spread territory completes whole through
 * generateCursedFrontier when the seen rim reaches it.
 * Keeper placement, flagged: nearest-clean territory
 * first, columns nearest clean ground first. */
export interface RimSpread {
  spread: number;
  mintedTiles: number;
  completedTiles: number;
  owed: number;
}

export function spreadCursedRim(
  ownerKey: string,
  count: number,
  opts: {
    curseHpForRing: (ring: number) => number;
    excluded?: Set<string>;
    nowMs?: number;
  },
): RimSpread {
  const out: RimSpread = { spread: 0, mintedTiles: 0, completedTiles: 0, owed: Math.max(0, Math.floor(count)) };
  if (out.owed <= 0) return out;
  const seed = frontierSeedFor(ownerKey);
  const now = opts.nowMs ?? Date.now();
  const loadTiles = () => sqlite.prepare(
    `SELECT id, q, r, cursed, z, frontier_relief AS frontierRelief
     FROM territory_tiles WHERE owner_key = ?`,
  ).all(ownerKey) as { id: number; q: number; r: number; cursed: number; z: number; frontierRelief: number }[];
  sqlite.transaction(() => {
    while (out.owed > 0) {
      const tiles = loadTiles();
      const ground = tiles.filter((t) => (t.z ?? 0) === 0);
      const clean = ground.filter((t) => !t.cursed);
      const cursed = ground.filter((t) => t.cursed);
      if (!clean.length || !cursed.length) return;
      const distClean = (q: number, r: number) =>
        Math.min(...clean.map((c) => hexDist(q - c.q, r - c.r)));
      const shore = shoreKeysOf(tiles as any);
      // The line mid-crossing finishes its territory first.
      let target = cursed
        .filter((t) => t.frontierRelief === 1)
        .sort((a, b) => distClean(a.q, a.r) - distClean(b.q, b.r) || a.q - b.q || a.r - b.r)[0] ?? null;
      if (!target) {
        const standing = new Set(ground.map((t) => `${t.q},${t.r}`));
        const candidates = new Map<string, { q: number; r: number }>();
        for (const t of cursed) {
          for (const [dq, dr] of AXIAL_DIRS) {
            const q = t.q + dq, r = t.r + dr, key = `${q},${r}`;
            if (standing.has(key) || opts.excluded?.has(key)) continue;
            if (distClean(q, r) < 2) continue; // past the cursed rim, never beside clean ground
            candidates.set(key, { q, r });
          }
        }
        const next = [...candidates.values()]
          .sort((a, b) => distClean(a.q, a.r) - distClean(b.q, b.r) || a.q - b.q || a.r - b.r)[0];
        if (!next) return; // nowhere lawful to spread — owed stands, never forced
        const hp = opts.curseHpForRing(hexDist(next.q, next.r));
        const info: any = sqlite.prepare(
          `INSERT INTO territory_tiles
             (owner_key, q, r, element, cursed, spark, building, created_at,
              last_passive_at, curse_hp, curse_max_hp, frontier_relief)
           VALUES (?, ?, ?, ?, 1, 0, NULL, ?, ?, ?, ?, 1)`,
        ).run(ownerKey, next.q, next.r, frontierElementAt(seed, next.q, next.r), now, now, hp, hp);
        target = { id: Number(info.lastInsertRowid), q: next.q, r: next.r, cursed: 1, z: 0, frontierRelief: 1 };
        out.mintedTiles++;
      }
      const already = new Set(
        (sqlite.prepare(
          "SELECT col_i AS i, col_j AS j FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND rim_spread = 1",
        ).all(ownerKey, target.id) as { i: number; j: number }[]).map((c) => `${c.i},${c.j}`),
      );
      const relief = new Map(
        frontierColumnsFor(seed, target.q, target.r, shore).map((c) => [`${c.i},${c.j}`, c]),
      );
      const cleanCentres = clean.map((c) => ({ i: COLUMN_LATTICE_STEP * c.q, j: COLUMN_LATTICE_STEP * c.r }));
      const pending = OWNED_OFFSETS
        .map((o) => ({
          i: COLUMN_LATTICE_STEP * target!.q + o.di,
          j: COLUMN_LATTICE_STEP * target!.r + o.dj,
        }))
        .filter((c) => !already.has(`${c.i},${c.j}`))
        .sort((a, b) =>
          Math.min(...cleanCentres.map((c) => hexDist(a.i - c.i, a.j - c.j)))
          - Math.min(...cleanCentres.map((c) => hexDist(b.i - c.i, b.j - c.j)))
          || a.i - b.i || a.j - b.j);
      if (!pending.length) {
        sqlite.prepare("UPDATE territory_tiles SET frontier_relief = ? WHERE id = ?")
          .run(FRONTIER_RELIEF_VERSION, target.id);
        out.completedTiles++;
        continue;
      }
      const batch = pending.slice(0, out.owed);
      const insert = sqlite.prepare(
        `INSERT INTO territory_column_state
           (owner_key, tile_id, col_i, col_j, offset_cubes,
            bank_root, bank_tide, bank_sky, bank_stone,
            terraform_mark, terraform_order, bottom_offset,
            placer_power, placer_awakened_id, rim_spread)
         VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, NULL, NULL, ?, NULL, NULL, 1)
         ON CONFLICT (owner_key, tile_id, col_i, col_j)
         DO UPDATE SET rim_spread = 1`,
      );
      for (const c of batch) {
        const rel = relief.get(`${c.i},${c.j}`);
        insert.run(ownerKey, target.id, c.i, c.j, rel?.offset ?? 0, rel?.bottom ?? 0);
      }
      out.spread += batch.length;
      out.owed -= batch.length;
      if (already.size + batch.length >= OWNED_OFFSETS.length) {
        sqlite.prepare("UPDATE territory_tiles SET frontier_relief = ? WHERE id = ?")
          .run(FRONTIER_RELIEF_VERSION, target.id);
        out.completedTiles++;
      }
    }
  })();
  return out;
}
