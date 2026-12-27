/**
 * THE BUILD SYSTEM, FIRST PUSH (Nigel, 2026-12-26) — snap-together
 * pieces for the 3D game only, wood/stone resources, alchemy-shrine
 * transmutation, planted forests, resource mail, fully-claimed
 * territory gate, flat foundations stepped underneath, homes with
 * assignment by build size, doors Awokin open for houses they are
 * assigned to or permitted in, grind + upkeep as active tending
 * (never absence punishment — anti-Duolingo law stands).
 *
 * STRUCTURAL SUPPORT (Nigel, 2026-12-26 21:09): "a system for
 * foundational coverage that keeps ceilings and walls from being
 * placed to far out without structural support. a ceiling needs a
 * wal of another ceiling to attacth to for support and a
 * foundation only supports two tiles our from its base" — read as:
 * a foundation supports tiles up to TWO tiles out from its base
 * cells; beyond that ceilings and walls refuse. A ceiling
 * (floor/roof) must attach to a supported wall or another
 * supported ceiling. A wall must stand on foundation, on a
 * supported ceiling/floor edge, or attach to a supported wall.
 * Support traces through the structure to the foundation;
 * demolishing a piece that holds others up refuses and says so.
 *
 * Keeper measures (Nigel to price): every cost, rate, time,
 * capacity and bonus below is marked KEEPER.
 *
 * Geometry law: the build grid is square cells of CELL_COLUMNS
 * column-units laid over the column lattice plane (column (i,j)
 * centre at x = i + j/2, y = (sqrt3/2) j, in column units).
 * A foundation's footprint is the whole hex columns whose centres
 * fall in the piece; each such column gets stepped fill from its
 * own top (whole bricks + fine eighths) up to the flat datum, so
 * the gap under the foundation is 0 by construction and measured
 * in the drive. Hex columns keep corners 30+60k, radius S/sqrt3,
 * full shared edges — the client draws the fill as those prisms.
 */
import { sqlite } from "./store.js";

export const CELL_COLUMNS = 6; // KEEPER: foundation cell side, column units
export const SKINS = [
  "dark-gothic", "mossy-rootbound", "sunbaked-terracotta",
  "pagoda-lacquer", "frost-pale", "ember-obsidian",
] as const;
export type Skin = (typeof SKINS)[number];

export const PIECE_COSTS: Record<string, { wood: number; stone: number }> = {
  // KEEPER measures from the loop sheets, Nigel to price.
  "foundation-square": { wood: 0, stone: 12 },
  "foundation-triangle": { wood: 0, stone: 6 },
  wall: { wood: 2, stone: 8 },
  door: { wood: 6, stone: 6 },
  window: { wood: 4, stone: 6 },
  "corner-post": { wood: 2, stone: 2 },
  floor: { wood: 8, stone: 0 },
  "roof-shingle": { wood: 10, stone: 0 },
  "roof-stone": { wood: 0, stone: 12 },
  "roof-triangle-shingle": { wood: 5, stone: 0 },
  "roof-triangle-stone": { wood: 0, stone: 6 },
  "alchemy-shrine": { wood: 10, stone: 20 },
  nest: { wood: 4, stone: 0 },
};
export const FILL_STONE_PER_COLUMN_BRICK = 2; // KEEPER
export const TRANSMUTE = { dark: 10, wood: 6, stone: 8 }; // KEEPER
export const TREE_GROW_MS = 24 * 3600 * 1000; // KEEPER
export const TREE_WOOD_YIELD = 12; // KEEPER
export const QUARRY_STONE_YIELD = 8; // KEEPER
export const WORK_MS_PER_COST = 4000; // KEEPER: build/channel pace
export const UPKEEP_PERIOD_MS = 7 * 24 * 3600 * 1000; // KEEPER
export const RESTED_XP = 10; // KEEPER: XP a spent rested charge pays

const SQRT3_2 = Math.sqrt(3) / 2;
const STEP = 17;
const DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const hexDist = (i: number, j: number) => (Math.abs(i) + Math.abs(j) + Math.abs(i + j)) / 2;
const OWNED = new Set<string>();
for (let di = -STEP; di <= STEP; di++) for (let dj = -STEP; dj <= STEP; dj++) {
  const d0 = hexDist(di, dj);
  let owns = true;
  for (const [dq, dr] of DIRS) {
    const dn = hexDist(di - STEP * dq, dj - STEP * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owns = false; break; }
  }
  if (owns) OWNED.add(`${di},${dj}`);
}

export function ensureBuildTables() {
  sqlite.exec(`
  CREATE TABLE IF NOT EXISTS build_resources (
    owner_key TEXT PRIMARY KEY, wood INTEGER NOT NULL DEFAULT 0, stone INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS snap_buildings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
    skin TEXT NOT NULL DEFAULT 'dark-gothic', datum_eighths INTEGER NOT NULL DEFAULT 0,
    store_wood INTEGER NOT NULL DEFAULT 0, store_stone INTEGER NOT NULL DEFAULT 0,
    upkeep_paid_until INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS snap_pieces (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL, building_id INTEGER,
    kind TEXT NOT NULL, skin TEXT NOT NULL DEFAULT 'dark-gothic',
    gx INTEGER NOT NULL, gy INTEGER NOT NULL, level INTEGER NOT NULL DEFAULT 0,
    rot INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'ordered',
    cost_wood INTEGER NOT NULL DEFAULT 0, cost_stone INTEGER NOT NULL DEFAULT 0,
    fill_eighths INTEGER NOT NULL DEFAULT 0, datum_eighths INTEGER NOT NULL DEFAULT 0,
    footprint TEXT NOT NULL DEFAULT '[]', territories TEXT NOT NULL DEFAULT '[]',
    builder_id INTEGER, door_open INTEGER NOT NULL DEFAULT 0,
    placed_at INTEGER NOT NULL DEFAULT 0, ready_at INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS snap_trees (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL,
    col_i INTEGER NOT NULL, col_j INTEGER NOT NULL, tile_id INTEGER NOT NULL,
    planted_at INTEGER NOT NULL, mature_at INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'growing', cut_ready_at INTEGER, cutter_id INTEGER);
  CREATE TABLE IF NOT EXISTS transmute_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL, shrine_id INTEGER NOT NULL,
    dark INTEGER NOT NULL, output TEXT NOT NULL, amount INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'working', ready_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS resource_mail (
    id INTEGER PRIMARY KEY AUTOINCREMENT, sender_key TEXT NOT NULL, receiver_key TEXT NOT NULL,
    wood INTEGER NOT NULL DEFAULT 0, stone INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, claimed_at INTEGER);
  CREATE TABLE IF NOT EXISTS home_residents (
    building_id INTEGER NOT NULL, awakened_id INTEGER NOT NULL, owner_key TEXT NOT NULL,
    PRIMARY KEY (building_id, awakened_id));
  CREATE TABLE IF NOT EXISTS home_permissions (
    building_id INTEGER NOT NULL, awakened_id INTEGER NOT NULL,
    PRIMARY KEY (building_id, awakened_id));
  CREATE TABLE IF NOT EXISTS awokin_home_state (
    awakened_id INTEGER PRIMARY KEY, rested_charges INTEGER NOT NULL DEFAULT 0,
    inside_building_id INTEGER, last_rest_at INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS quarry_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL, tile_id INTEGER NOT NULL,
    col_i INTEGER NOT NULL, col_j INTEGER NOT NULL, awakened_id INTEGER,
    state TEXT NOT NULL DEFAULT 'working', ready_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
  `);
}

type Row = Record<string, any>;
const all = (sql: string, ...a: any[]) => sqlite.prepare(sql).all(...a) as Row[];
const one = (sql: string, ...a: any[]) => sqlite.prepare(sql).get(...a) as Row | undefined;
const run = (sql: string, ...a: any[]) => sqlite.prepare(sql).run(...a);

export function purse(owner: string) {
  run("INSERT OR IGNORE INTO build_resources (owner_key) VALUES (?)", owner);
  const r = one("SELECT wood, stone FROM build_resources WHERE owner_key = ?", owner)!;
  const dark = one("SELECT shadow_matter AS d FROM tender_progress WHERE owner_key = ?", owner);
  return { wood: r.wood, stone: r.stone, darkMatter: Math.floor(dark?.d ?? 0) };
}
function addRes(owner: string, wood: number, stone: number) {
  run("INSERT OR IGNORE INTO build_resources (owner_key) VALUES (?)", owner);
  run("UPDATE build_resources SET wood = wood + ?, stone = stone + ? WHERE owner_key = ?", wood, stone, owner);
}

/* ── territories & columns ─────────────────────────────── */
function tileAt(owner: string, q: number, r: number) {
  return one("SELECT * FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ? AND z = 0", owner, q, r);
}
export function claimedCount(owner: string, tile: Row): number {
  if (!tile.cursed && !tile.founding) return 289;
  const r = one("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND purified = 1", owner, tile.id);
  return Math.min(289, Number(r?.n ?? 0));
}
const isClaimed = (owner: string, tile: Row) => !tile.cursed && !tile.founding;
function crownEighths(tile: Row): number {
  // Server crown: tray stack height in cubes (crownHexesOf), x8.
  const sealed = Number(tile.sealed_trays ?? 0);
  const h = tile.cursed ? 0 : Math.max(0, Math.min(6, sealed + (Number(tile.grow_points ?? 0) > 0 || sealed === 0 ? 1 : 0)));
  return h * 8 + Math.max(0, Number(tile.z ?? 0)) * 8;
}
function columnTopEighths(owner: string, tile: Row, i: number, j: number): number {
  const c = one("SELECT offset_cubes AS o, surface_eighths AS e FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, tile.id, i, j);
  return crownEighths(tile) + (c ? Number(c.o) * 8 + Number(c.e) : 0);
}
/** Which territory owns column (i,j) — nearest centre, fixed tie side. */
function ownerTileOf(owner: string, i: number, j: number): Row | null {
  const q0 = Math.round(i / STEP), r0 = Math.round(j / STEP);
  for (let dq = -1; dq <= 1; dq++) for (let dr = -1; dr <= 1; dr++) {
    const q = q0 + dq, r = r0 + dr;
    if (OWNED.has(`${i - STEP * q},${j - STEP * r}`)) return tileAt(owner, q, r) ?? null;
  }
  return null;
}
/** Whole hex columns whose centres fall in a build cell (or its triangle half). */
export function footprintColumns(kind: string, gx: number, gy: number, rot: number) {
  const x0 = gx * CELL_COLUMNS, y0 = gy * CELL_COLUMNS;
  const cols: { i: number; j: number }[] = [];
  const jMin = Math.floor(y0 / SQRT3_2) - 1, jMax = Math.ceil((y0 + CELL_COLUMNS) / SQRT3_2) + 1;
  for (let j = jMin; j <= jMax; j++) {
    const y = SQRT3_2 * j;
    if (y < y0 || y >= y0 + CELL_COLUMNS) continue;
    const iMin = Math.floor(x0 - j / 2) - 1, iMax = Math.ceil(x0 + CELL_COLUMNS - j / 2) + 1;
    for (let i = iMin; i <= iMax; i++) {
      const x = i + j / 2;
      if (x < x0 || x >= x0 + CELL_COLUMNS) continue;
      if (kind.includes("triangle")) {
        const u = (x - x0) / CELL_COLUMNS, v = (y - y0) / CELL_COLUMNS;
        const inside = rot === 0 ? u + v < 1 : rot === 1 ? u > v : rot === 2 ? u + v > 1 : u < v;
        if (!inside) continue;
      }
      cols.push({ i, j });
    }
  }
  return cols;
}

/* ── structural support: foundational coverage ─────────── */
export const FOUNDATION_COVERAGE_TILES = 2; // Nigel: two tiles out from its base
const VERTICAL = ["wall", "door", "window", "corner-post"];
const isCeiling = (kind: string) => kind === "floor" || kind.startsWith("roof");
type PieceLike = { id?: number; kind: string; gx: number; gy: number; level: number; rot: number };
const asPiece = (p: Row): PieceLike => ({ id: p.id, kind: p.kind, gx: Number(p.gx), gy: Number(p.gy), level: Number(p.level), rot: Number(p.rot) });
/** Wall segment endpoints on grid points; rot 0/1/2/3 = north/east/south/west edge. */
function wallSegment(p: PieceLike): [number, number][] {
  const { gx, gy, rot } = p;
  return rot === 0 ? [[gx, gy + 1], [gx + 1, gy + 1]]
    : rot === 1 ? [[gx + 1, gy], [gx + 1, gy + 1]]
    : rot === 2 ? [[gx, gy], [gx + 1, gy]]
    : [[gx, gy], [gx, gy + 1]];
}
const postPoint = (p: PieceLike): [number, number] =>
  [p.gx + (p.rot === 1 || p.rot === 2 ? 1 : 0), p.gy + (p.rot === 0 || p.rot === 1 ? 1 : 0)];
const segKey = (s: [number, number][]) => s.map((q) => q.join(",")).sort().join("|");
const cellEdgeKeys = (gx: number, gy: number) => [0, 1, 2, 3].map((rot) => segKey(wallSegment({ kind: "wall", gx, gy, level: 0, rot })));
/** Cells a piece stands over: a wall's edge is shared by two cells,
 *  a corner post's point by four — coverage reads the nearer cell. */
function cellsUnder(p: PieceLike): [number, number][] {
  if (p.kind === "corner-post") {
    const [px, py] = postPoint(p);
    return [[px - 1, py - 1], [px, py - 1], [px - 1, py], [px, py]];
  }
  if (VERTICAL.includes(p.kind)) {
    const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][p.rot];
    return [[p.gx, p.gy], [p.gx + d[0], p.gy + d[1]]];
  }
  return [[p.gx, p.gy]];
}
/** Tiles out from the nearest foundation base cell (diagonal = 1 tile). */
function tilesOut(p: PieceLike, foundationCells: [number, number][]): number {
  let best = Infinity;
  for (const [cx, cy] of cellsUnder(p))
    for (const [fx, fy] of foundationCells)
      best = Math.min(best, Math.max(Math.abs(cx - fx), Math.abs(cy - fy)));
  return best;
}
function verticalsAttach(a: PieceLike, b: PieceLike): boolean {
  const ptsA = a.kind === "corner-post" ? [postPoint(a)] : wallSegment(a);
  const ptsB = b.kind === "corner-post" ? [postPoint(b)] : wallSegment(b);
  return ptsA.some(([x, y]) => ptsB.some(([u, v]) => x === u && y === v));
}
/** What holds this piece up, given the already-supported pieces —
 *  or null when nothing does. Coverage is checked by the caller. */
function attachmentVia(p: PieceLike, supported: PieceLike[], foundationCells: [number, number][]): string | null {
  if (p.kind.startsWith("foundation")) return "its own foundation base";
  if (p.kind === "alchemy-shrine") return "its own ground";
  if (isCeiling(p.kind)) {
    const edges = cellEdgeKeys(p.gx, p.gy);
    for (const s of supported) {
      if (VERTICAL.includes(s.kind) && s.kind !== "corner-post" && s.level === p.level
        && edges.includes(segKey(wallSegment(s)))) return "attaches to a wall";
      if (isCeiling(s.kind) && s.level === p.level && s.id !== p.id
        && Math.abs(s.gx - p.gx) + Math.abs(s.gy - p.gy) === 1) return "attaches to another ceiling";
      if (isCeiling(s.kind) && s.level === p.level && s.gx === p.gx && s.gy === p.gy && s.rot !== p.rot)
        return "attaches to another ceiling";
    }
    return null;
  }
  if (VERTICAL.includes(p.kind)) {
    if (p.level === 1 && cellsUnder(p).some(([cx, cy]) => foundationCells.some(([fx, fy]) => fx === cx && fy === cy)))
      return "stands on the foundation";
    for (const s of supported) {
      if (isCeiling(s.kind) && s.level === p.level - 1) {
        if (p.kind === "corner-post") {
          const [px, py] = postPoint(p);
          if (px >= s.gx && px <= s.gx + 1 && py >= s.gy && py <= s.gy + 1) return "stands on a supported ceiling";
        } else if (cellEdgeKeys(s.gx, s.gy).includes(segKey(wallSegment(p)))) return "stands on a supported ceiling edge";
      }
      if (VERTICAL.includes(s.kind) && s.id !== p.id) {
        // Stacked on the same segment/point one level down, or
        // attached side-to-side at the same level (shared corner).
        const stacked = s.level === p.level - 1 && (p.kind === "corner-post" || s.kind === "corner-post"
          ? verticalsAttach(p, s) && p.gx === s.gx && p.gy === s.gy && p.rot === s.rot && p.kind === s.kind
          : segKey(wallSegment(p)) === segKey(wallSegment(s)));
        if (stacked) return "stands on a supported wall";
        if (s.level === p.level && verticalsAttach(p, s)) return "attaches to a supported wall";
      }
    }
    return null;
  }
  // Nest and anything else: stands on foundation or a supported ceiling under it.
  if (p.level === 1 && foundationCells.some(([fx, fy]) => fx === p.gx && fy === p.gy)) return "stands on the foundation";
  if (supported.some((s) => isCeiling(s.kind) && s.level === p.level - 1 && s.gx === p.gx && s.gy === p.gy))
    return "stands on a supported ceiling";
  return null;
}
/** Fixpoint: foundations seed support; a piece joins when something
 *  already supported holds it and it stands within coverage.
 *  Ordered (ghost) pieces count, as they did for the old under-check:
 *  a wall ordered a breath ago can carry the roof ordered next. */
function supportedPieces(pieces: PieceLike[]): PieceLike[] {
  const foundationCells = pieces.filter((p) => p.kind.startsWith("foundation"))
    .map((p) => [p.gx, p.gy] as [number, number]);
  const supported = pieces.filter((p) => p.kind.startsWith("foundation") || p.kind === "alchemy-shrine");
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of pieces) {
      if (supported.includes(p)) continue;
      if (tilesOut(p, foundationCells) > FOUNDATION_COVERAGE_TILES) continue;
      if (attachmentVia(p, supported, foundationCells)) { supported.push(p); grew = true; }
    }
  }
  return supported;
}
export interface Support {
  ok: boolean; verdict: "supported" | "too-far" | "nothing-to-attach" | "no-foundation";
  distanceTiles: number | null; via?: string; reason?: string;
}
export function supportVerdict(candidate: PieceLike, buildingPieces: PieceLike[]): Support {
  if (candidate.kind.startsWith("foundation") || candidate.kind === "alchemy-shrine")
    return { ok: true, verdict: "supported", distanceTiles: 0, via: candidate.kind === "alchemy-shrine" ? "its own ground" : "its own foundation base" };
  const foundationCells = buildingPieces.filter((p) => p.kind.startsWith("foundation"))
    .map((p) => [p.gx, p.gy] as [number, number]);
  if (!foundationCells.length)
    return { ok: false, verdict: "no-foundation", distanceTiles: null, reason: "That piece needs a foundation first — place it on a building." };
  const dist = tilesOut(candidate, foundationCells);
  if (dist > FOUNDATION_COVERAGE_TILES)
    return { ok: false, verdict: "too-far", distanceTiles: dist,
      reason: `Too far from the foundation — a foundation only supports two tiles out from its base, and that stands ${dist} tiles out. Extend the foundation, or build closer in.` };
  const via = attachmentVia(candidate, supportedPieces(buildingPieces), foundationCells);
  if (!via)
    return { ok: false, verdict: "nothing-to-attach", distanceTiles: dist,
      reason: isCeiling(candidate.kind)
        ? "Nothing to attach to — a ceiling needs a wall or another ceiling to attach to for support."
        : "Nothing to stand on or attach to — a wall must stand on the foundation, on a supported ceiling or floor edge, or attach to a supported wall." };
  return { ok: true, verdict: "supported", distanceTiles: dist, via };
}

export interface Quote {
  ok: boolean; reason?: string; wood: number; stone: number;
  fillEighths: number; datumEighths: number; gapEighths: number;
  territories: { tileId: number; q: number; r: number; claimed: number }[];
  footprint: { i: number; j: number; top: number; tileId: number }[];
  shortfall: { wood: number; stone: number };
  support: Support;
}
export function quotePiece(owner: string, kind: string, gx: number, gy: number, level: number, rot: number, buildingId?: number | null): Quote {
  const base = PIECE_COSTS[kind];
  const p = purse(owner);
  const empty: Quote = { ok: false, wood: 0, stone: 0, fillEighths: 0, datumEighths: 0, gapEighths: 0, territories: [], footprint: [], shortfall: { wood: 0, stone: 0 },
    support: { ok: false, verdict: "no-foundation", distanceTiles: null } };
  if (!base) return { ...empty, reason: `No such piece: ${kind}` };
  const groundKind = kind.startsWith("foundation") || kind === "alchemy-shrine";
  let footprint: Quote["footprint"] = [];
  let territories: Quote["territories"] = [];
  let fill = 0, datum = 0;
  if (groundKind) {
    const cols = footprintColumns(kind, gx, gy, rot);
    const byTile = new Map<number, Row>();
    for (const c of cols) {
      const t = ownerTileOf(owner, c.i, c.j);
      if (!t) return { ...empty, reason: "That ground is not your land." };
      byTile.set(t.id, t);
      footprint.push({ ...c, top: columnTopEighths(owner, t, c.i, c.j), tileId: t.id });
    }
    territories = [...byTile.values()].map((t) => ({ tileId: t.id, q: t.q, r: t.r, claimed: claimedCount(owner, t) }));
    const unclaimed = territories.find((t) => t.claimed < 289);
    if (unclaimed) return { ...empty, territories, footprint, reason: `Territory ${unclaimed.q},${unclaimed.r} stands ${unclaimed.claimed}/289 claimed — a territory must be fully claimed to build on it.` };
    const highest = Math.max(...footprint.map((c) => c.top));
    const building = buildingId ? one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner) : undefined;
    datum = building ? Number(building.datum_eighths) : highest;
    if (highest > datum) return { ...empty, territories, footprint, datumEighths: datum, reason: "The ground there stands above this building's flat plane — mine it down, or start the foundation there as its own plane." };
    fill = footprint.reduce((s, c) => s + (datum - c.top), 0);
  } else {
    const building = buildingId ? one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner) : undefined;
    if (!building) return { ...empty, reason: "That piece needs a foundation first — place it on a building." };
    datum = Number(building.datum_eighths);
    const fnd = all("SELECT territories FROM snap_pieces WHERE building_id = ? AND kind LIKE 'foundation%'", buildingId);
    const ids = new Set<number>();
    for (const f of fnd) for (const id of JSON.parse(f.territories || "[]")) ids.add(id);
    for (const id of ids) {
      const t = one("SELECT * FROM territory_tiles WHERE id = ?", id);
      if (t) territories.push({ tileId: t.id, q: t.q, r: t.r, claimed: claimedCount(owner, t) });
    }
    const unclaimed = territories.find((t) => t.claimed < 289);
    if (unclaimed) return { ...empty, territories, reason: `Territory ${unclaimed.q},${unclaimed.r} stands ${unclaimed.claimed}/289 claimed — building waits on the full claim.` };
    const pieces = all("SELECT * FROM snap_pieces WHERE building_id = ?", buildingId).map(asPiece);
    const support = supportVerdict({ kind, gx, gy, level, rot }, pieces);
    if (!support.ok) return { ...empty, territories, datumEighths: datum, support, reason: support.reason };
    return {
      ok: true, wood: base.wood, stone: base.stone, fillEighths: 0, datumEighths: datum,
      gapEighths: 0, territories, footprint, support,
      shortfall: { wood: Math.max(0, base.wood - p.wood), stone: Math.max(0, base.stone - p.stone) },
    };
  }
  const fillStone = Math.ceil((fill / 8) * FILL_STONE_PER_COLUMN_BRICK);
  const wood = base.wood, stone = base.stone + fillStone;
  return {
    ok: true, wood, stone, fillEighths: fill, datumEighths: datum,
    gapEighths: 0, territories, footprint,
    support: supportVerdict({ kind, gx, gy, level, rot }, []),
    shortfall: { wood: Math.max(0, wood - p.wood), stone: Math.max(0, stone - p.stone) },
  };
}

function slotConflict(owner: string, kind: string, gx: number, gy: number, level: number, rot: number): string | null {
  const pieces = all("SELECT * FROM snap_pieces WHERE owner_key = ? AND gx = ? AND gy = ? AND level = ?", owner, gx, gy, level);
  for (const pc of pieces) {
    if (kind.startsWith("foundation") && String(pc.kind).startsWith("foundation")) {
      if (kind === "foundation-square" || pc.kind === "foundation-square") return "A foundation already stands in that cell.";
      if (Math.abs(rot - Number(pc.rot)) !== 2) return "That triangle half already stands there.";
    }
    if ((kind === "wall" || kind === "door" || kind === "window") && ["wall", "door", "window"].includes(pc.kind) && Number(pc.rot) === rot)
      return "That edge already carries a wall piece.";
    if (kind.startsWith("roof") && String(pc.kind).startsWith("roof")) {
      if (!kind.includes("triangle") || !String(pc.kind).includes("triangle") || Number(pc.rot) === rot)
        return "A roof piece already covers that cell.";
    }
    if (kind === pc.kind && ["floor", "alchemy-shrine", "nest", "corner-post"].includes(kind) && Number(pc.rot) === rot)
      return `A ${kind} already stands there.`;
  }
  // The neighbouring cell's opposite edge is the same physical edge.
  if (kind === "wall" || kind === "door" || kind === "window") {
    const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot];
    const n = one(`SELECT id FROM snap_pieces WHERE owner_key = ? AND gx = ? AND gy = ? AND level = ? AND rot = ? AND kind IN ('wall','door','window')`,
      owner, gx + d[0], gy + d[1], level, (rot + 2) % 4);
    if (n) return "That edge already carries a wall piece from the next cell.";
  }
  return null;
}

function fieldedBuilder(owner: string): number | null {
  const r = one("SELECT awakened_id AS id FROM field_placements WHERE owner_key = ? ORDER BY id LIMIT 1", owner);
  return r ? Number(r.id) : null;
}
export function settleBuild(owner: string, now = Date.now()) {
  ensureBuildTables();
  // Pieces rise while a builder stands fielded; carried-in share = progress.
  const builder = fieldedBuilder(owner);
  for (const pc of all("SELECT * FROM snap_pieces WHERE owner_key = ? AND state = 'ordered'", owner)) {
    if (builder && now >= Number(pc.ready_at)) run("UPDATE snap_pieces SET state = 'standing', builder_id = COALESCE(builder_id, ?) WHERE id = ?", builder, pc.id);
  }
  for (const job of all("SELECT * FROM transmute_jobs WHERE owner_key = ? AND state = 'working' AND ready_at <= ?", owner, now)) {
    addRes(owner, job.output === "wood" ? job.amount : 0, job.output === "stone" ? job.amount : 0);
    run("UPDATE transmute_jobs SET state = 'done' WHERE id = ?", job.id);
  }
  for (const t of all("SELECT * FROM snap_trees WHERE owner_key = ? AND state = 'cutting' AND cut_ready_at <= ?", owner, now)) {
    addRes(owner, homeYield(owner, t.tile_id, TREE_WOOD_YIELD), 0);
    run("UPDATE snap_trees SET state = 'felled' WHERE id = ?", t.id);
  }
  for (const q of all("SELECT * FROM quarry_jobs WHERE owner_key = ? AND state = 'working' AND ready_at <= ?", owner, now)) {
    const c = one("SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, q.tile_id, q.col_i, q.col_j);
    if (c && Number(c.o) > -2) {
      run("UPDATE territory_column_state SET offset_cubes = offset_cubes - 1 WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, q.tile_id, q.col_i, q.col_j);
      addRes(owner, 0, homeYield(owner, q.tile_id, QUARRY_STONE_YIELD));
    }
    run("UPDATE quarry_jobs SET state = 'done' WHERE id = ?", q.id);
  }
}
/** Home-ground work bonus (KEEPER +10%): a resident home on the work's territory. */
function homeYield(owner: string, tileId: number, base: number): number {
  const homes = all(`SELECT b.id, p.territories FROM snap_buildings b JOIN snap_pieces p ON p.building_id = b.id
    WHERE b.owner_key = ? AND p.kind LIKE 'foundation%'`, owner);
  for (const h of homes) {
    if (JSON.parse(h.territories || "[]").includes(tileId)) {
      const residents = one("SELECT COUNT(*) AS n FROM home_residents WHERE building_id = ?", h.id);
      if (Number(residents?.n ?? 0) > 0) return Math.round(base * 1.1);
    }
  }
  return base;
}

export function placePiece(owner: string, a: { kind: string; skin: string; gx: number; gy: number; level: number; rot: number; buildingId?: number | null }) {
  ensureBuildTables(); settleBuild(owner);
  const skin = (SKINS as readonly string[]).includes(a.skin) ? a.skin : "dark-gothic";
  const conflict = slotConflict(owner, a.kind, a.gx, a.gy, a.level, a.rot);
  if (conflict) return { ok: false as const, reason: conflict };
  let buildingId = a.buildingId ?? null;
  // A foundation beside an existing foundation joins that building
  // (extending the flat plane); otherwise it founds a new building.
  if (a.kind.startsWith("foundation") && !buildingId) {
    const adj = one(`SELECT building_id AS b FROM snap_pieces WHERE owner_key = ? AND kind LIKE 'foundation%'
      AND ABS(gx - ?) + ABS(gy - ?) = 1 AND building_id IS NOT NULL LIMIT 1`, owner, a.gx, a.gy);
    if (adj) buildingId = Number(adj.b);
  }
  if (!a.kind.startsWith("foundation") && a.kind !== "alchemy-shrine" && !buildingId)
    return { ok: false as const, reason: "That piece needs a foundation first — place it on a building." };
  // Structural support (foundational coverage, two tiles out,
  // ceiling/wall attachment) is judged in the quote below and
  // refuses there with its reason spoken.
  const q = quotePiece(owner, a.kind, a.gx, a.gy, a.level, a.rot, buildingId);
  if (!q.ok) return { ok: false as const, reason: q.reason ?? "That piece cannot stand there." };
  if (q.shortfall.wood || q.shortfall.stone)
    return { ok: false as const, reason: `Short ${q.shortfall.wood} wood and ${q.shortfall.stone} stone for that piece.`, quote: q };
  addRes(owner, -q.wood, -q.stone);
  const now = Date.now();
  if (a.kind.startsWith("foundation") && !buildingId) {
    const r = run("INSERT INTO snap_buildings (owner_key, skin, datum_eighths, upkeep_paid_until, created_at) VALUES (?, ?, ?, ?, ?)",
      owner, skin, q.datumEighths, now + UPKEEP_PERIOD_MS, now);
    buildingId = Number(r.lastInsertRowid);
  }
  const duration = Math.max(1000, (q.wood + q.stone) * WORK_MS_PER_COST);
  const r = run(`INSERT INTO snap_pieces (owner_key, building_id, kind, skin, gx, gy, level, rot, state,
    cost_wood, cost_stone, fill_eighths, datum_eighths, footprint, territories, builder_id, placed_at, ready_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ordered', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    owner, buildingId, a.kind, skin, a.gx, a.gy, a.level, a.rot, q.wood, q.stone,
    q.fillEighths, q.datumEighths, JSON.stringify(q.footprint),
    JSON.stringify(q.territories.map((t) => t.tileId)), fieldedBuilder(owner), now, now + duration);
  return { ok: true as const, pieceId: Number(r.lastInsertRowid), buildingId, quote: q, purse: purse(owner) };
}

export function demolishPiece(owner: string, pieceId: number) {
  settleBuild(owner);
  const pc = one("SELECT * FROM snap_pieces WHERE id = ? AND owner_key = ?", pieceId, owner);
  if (!pc) return { ok: false as const, reason: "No such piece of yours." };
  if (pc.building_id) {
    // Nothing may be left standing with no structural support:
    // refuse demolition that would orphan pieces, and say what
    // this piece holds up. (Chosen over cascade collapse.)
    const pieces = all("SELECT * FROM snap_pieces WHERE building_id = ?", pc.building_id).map(asPiece);
    const before = new Set(supportedPieces(pieces).map((p) => p.id));
    const after = new Set(supportedPieces(pieces.filter((p) => p.id !== pieceId)).map((p) => p.id));
    const orphaned = pieces.filter((p) => p.id !== pieceId && before.has(p.id) && !after.has(p.id));
    if (orphaned.length) {
      const kinds = [...new Set(orphaned.map((p) => p.kind))].join(", ");
      return { ok: false as const, reason: `That ${pc.kind} holds up ${orphaned.length} piece${orphaned.length === 1 ? "" : "s"} (${kinds}) — take those down first, or they would stand with no structural support.` };
    }
  }
  const refundWood = Math.floor(Number(pc.cost_wood) / 2), refundStone = Math.floor(Number(pc.cost_stone) / 2); // KEEPER half
  run("DELETE FROM snap_pieces WHERE id = ?", pieceId);
  addRes(owner, refundWood, refundStone);
  return { ok: true as const, refundWood, refundStone, purse: purse(owner) };
}

/* ── homes ─────────────────────────────────────────────── */
export function buildingView(owner: string, b: Row) {
  const pieces = all("SELECT * FROM snap_pieces WHERE building_id = ? ORDER BY id", b.id);
  const standing = pieces.filter((p) => p.state === "standing");
  const cells = new Map<string, { gx: number; gy: number }>();
  for (const p of standing) if (String(p.kind).startsWith("foundation")) cells.set(`${p.gx},${p.gy}`, { gx: p.gx, gy: p.gy });
  const cellList = [...cells.values()];
  const edgeHas = (gx: number, gy: number, rot: number) => standing.some((p) =>
    ["wall", "door", "window"].includes(p.kind) && Number(p.level) === 1 &&
    ((p.gx === gx && p.gy === gy && Number(p.rot) === rot) ||
     (p.gx === gx + [0, 1, 0, -1][rot] && p.gy === gy + [1, 0, -1, 0][rot] && Number(p.rot) === (rot + 2) % 4)));
  let enclosed = cellList.length > 0;
  for (const c of cellList) for (let rot = 0; rot < 4; rot++) {
    const n = `${c.gx + [0, 1, 0, -1][rot]},${c.gy + [1, 0, -1, 0][rot]}`;
    if (!cells.has(n) && !edgeHas(c.gx, c.gy, rot)) enclosed = false;
  }
  const doors = standing.filter((p) => p.kind === "door");
  const roofCells = new Set(standing.filter((p) => String(p.kind).startsWith("roof")).map((p) => `${p.gx},${p.gy}`));
  const roofed = cellList.length > 0 && cellList.every((c) => roofCells.has(`${c.gx},${c.gy}`));
  const isHome = enclosed && roofed && doors.length > 0;
  const size = cellList.length;
  const kind = size <= 4 ? "house" : size <= 12 ? "fort" : "castle"; // KEEPER size bands
  const nests = standing.filter((p) => p.kind === "nest").length;
  const capacity = isHome ? size * 2 + nests : 0; // KEEPER
  const residents = all(`SELECT r.awakened_id AS awakenedId, a.name FROM home_residents r
    JOIN awakened a ON a.id = r.awakened_id WHERE r.building_id = ?`, b.id);
  const permitted = all("SELECT awakened_id AS awakenedId FROM home_permissions WHERE building_id = ?", b.id).map((r) => r.awakenedId);
  return {
    id: b.id, name: b.name, skin: b.skin, datumEighths: b.datum_eighths,
    cells: size, kind, level: 1 + Math.floor(size / 4), enclosed, roofed,
    isHome, capacity, residents, permitted,
    storeWood: b.store_wood, storeStone: b.store_stone,
    upkeepPaidUntil: b.upkeep_paid_until,
    upkeepCost: { wood: size, stone: size }, // KEEPER per period
    pieces: pieces.map(pieceView),
  };
}
function pieceView(p: Row) {
  const now = Date.now();
  const span = Math.max(1, Number(p.ready_at) - Number(p.placed_at));
  const progress = p.state === "standing" ? 1 : Math.max(0, Math.min(1, (now - Number(p.placed_at)) / span));
  return {
    id: p.id, buildingId: p.building_id, kind: p.kind, skin: p.skin,
    gx: p.gx, gy: p.gy, level: p.level, rot: p.rot, state: p.state, progress,
    costWood: p.cost_wood, costStone: p.cost_stone, fillEighths: p.fill_eighths,
    datumEighths: p.datum_eighths, footprint: JSON.parse(p.footprint || "[]"),
    territories: JSON.parse(p.territories || "[]"), builderId: p.builder_id, doorOpen: !!p.door_open,
  };
}
export function buildState(owner: string) {
  ensureBuildTables(); settleBuild(owner);
  const buildings = all("SELECT * FROM snap_buildings WHERE owner_key = ? ORDER BY id", owner).map((b) => buildingView(owner, b));
  const loose = all("SELECT * FROM snap_pieces WHERE owner_key = ? AND building_id IS NULL ORDER BY id", owner).map(pieceView);
  const trees = all("SELECT * FROM snap_trees WHERE owner_key = ? AND state != 'felled' ORDER BY id", owner).map((t) => ({
    id: t.id, i: t.col_i, j: t.col_j, tileId: t.tile_id,
    growth: Math.max(0, Math.min(1, (Date.now() - Number(t.planted_at)) / (Number(t.mature_at) - Number(t.planted_at)))),
    state: t.state, mature: Date.now() >= Number(t.mature_at),
  }));
  const mail = all(`SELECT m.*, t.tender_name AS senderName FROM resource_mail m
    LEFT JOIN tenders t ON ('tender:' || t.id) = m.sender_key
    WHERE m.receiver_key = ? ORDER BY m.id DESC LIMIT 50`, owner);
  const party = all(`SELECT p.awakened_id AS awakenedId, a.name FROM tender_party p JOIN awakened a ON a.id = p.awakened_id WHERE p.owner_key = ?`, owner);
  return { purse: purse(owner), skins: SKINS, costs: PIECE_COSTS, buildings, loosePieces: loose, trees, mail, party };
}

function ownAwokin(owner: string, awakenedId: number) {
  return one("SELECT id, name FROM awakened WHERE id = ? AND owner_key = ?", awakenedId, owner);
}
export function assignResident(owner: string, buildingId: number, awakenedId: number, assign: boolean) {
  settleBuild(owner);
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  if (!ownAwokin(owner, awakenedId)) return { ok: false as const, reason: "That Awokin is not yours." };
  if (!assign) { run("DELETE FROM home_residents WHERE building_id = ? AND awakened_id = ?", buildingId, awakenedId); return { ok: true as const, building: buildingView(owner, b) }; }
  const view = buildingView(owner, b);
  if (!view.isHome) return { ok: false as const, reason: "That building is not a home yet — enclosed walls, a door and a roof over every foundation cell make one." };
  if (view.residents.some((r: any) => r.awakenedId === awakenedId)) return { ok: true as const, building: view };
  if (view.residents.length >= view.capacity)
    return { ok: false as const, reason: `That ${view.kind} houses ${view.capacity} — it stands full. Build bigger, or add nests.` };
  run("DELETE FROM home_residents WHERE awakened_id = ? AND owner_key = ?", awakenedId, owner);
  run("INSERT INTO home_residents (building_id, awakened_id, owner_key) VALUES (?, ?, ?)", buildingId, awakenedId, owner);
  return { ok: true as const, building: buildingView(owner, b) };
}
export function assignParty(owner: string, buildingId: number) {
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  const view = buildingView(owner, b);
  if (!view.isHome) return { ok: false as const, reason: "That building is not a home yet." };
  const party = all("SELECT awakened_id AS id FROM tender_party WHERE owner_key = ?", owner);
  if (!party.length) return { ok: false as const, reason: "Your party stands empty." };
  // Companies themselves are not built (fence-stopped); the party is
  // the real standing group, assigned whole. Flagged in the report.
  const fresh = party.filter((p) => !view.residents.some((r: any) => r.awakenedId === p.id));
  if (view.residents.length + fresh.length > view.capacity)
    return { ok: false as const, reason: `Your party of ${party.length} will not fit — that ${view.kind} houses ${view.capacity}.` };
  for (const p of fresh) {
    run("DELETE FROM home_residents WHERE awakened_id = ? AND owner_key = ?", p.id, owner);
    run("INSERT INTO home_residents (building_id, awakened_id, owner_key) VALUES (?, ?, ?)", buildingId, p.id, owner);
  }
  return { ok: true as const, building: buildingView(owner, b) };
}
export function setPermission(owner: string, buildingId: number, awakenedId: number, allow: boolean) {
  const b = one("SELECT id FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b || !ownAwokin(owner, awakenedId)) return { ok: false as const, reason: "No such building or Awokin of yours." };
  if (allow) run("INSERT OR IGNORE INTO home_permissions (building_id, awakened_id) VALUES (?, ?)", buildingId, awakenedId);
  else run("DELETE FROM home_permissions WHERE building_id = ? AND awakened_id = ?", buildingId, awakenedId);
  return { ok: true as const };
}
function doorPermitted(buildingId: number, awakenedId: number | null): boolean {
  if (awakenedId == null) return true; // the Tender's own hand
  return !!one("SELECT 1 AS x FROM home_residents WHERE building_id = ? AND awakened_id = ?", buildingId, awakenedId)
    || !!one("SELECT 1 AS x FROM home_permissions WHERE building_id = ? AND awakened_id = ?", buildingId, awakenedId);
}
export function useDoor(owner: string, pieceId: number, awakenedId: number | null, act: "open" | "shut" | "enter" | "exit", enemy = false) {
  settleBuild(owner);
  const pc = one("SELECT * FROM snap_pieces WHERE id = ? AND owner_key = ? AND kind = 'door' AND state = 'standing'", pieceId, owner);
  if (!pc) return { ok: false as const, reason: "No standing door there." };
  const permitted = !enemy && doorPermitted(Number(pc.building_id), awakenedId);
  if (act === "open" || act === "shut") {
    if (!permitted) return { ok: false as const, reason: "That door is not theirs to open — only residents and permitted Awokin may." };
    run("UPDATE snap_pieces SET door_open = ? WHERE id = ?", act === "open" ? 1 : 0, pieceId);
    return { ok: true as const, doorOpen: act === "open" };
  }
  // enter / exit: a shut door bars the unpermitted and enemies;
  // a permitted Awokin opens it, passes, and shuts it behind them.
  if (!pc.door_open && !permitted)
    return { ok: false as const, reason: enemy ? "The shut door bars the cursed thing." : "The shut door bars them — they are not assigned or permitted here." };
  if (awakenedId != null) {
    run(`INSERT INTO awokin_home_state (awakened_id, inside_building_id) VALUES (?, ?)
      ON CONFLICT(awakened_id) DO UPDATE SET inside_building_id = excluded.inside_building_id`,
      awakenedId, act === "enter" ? pc.building_id : null);
  }
  run("UPDATE snap_pieces SET door_open = 0 WHERE id = ?", pieceId);
  return { ok: true as const, inside: act === "enter", doorOpen: false };
}
export function restAtHome(owner: string, awakenedId: number) {
  settleBuild(owner);
  const res = one("SELECT building_id AS b FROM home_residents WHERE awakened_id = ? AND owner_key = ?", awakenedId, owner);
  if (!res) return { ok: false as const, reason: "That Awokin has no home assigned." };
  const st = one("SELECT * FROM awokin_home_state WHERE awakened_id = ?", awakenedId);
  if (!st || Number(st.inside_building_id) !== Number(res.b))
    return { ok: false as const, reason: "They must be inside their home to rest there." };
  const b = one("SELECT * FROM snap_buildings WHERE id = ?", res.b)!;
  if (Number(b.upkeep_paid_until) < Date.now())
    return { ok: false as const, reason: "The home's upkeep stands unpaid — its bonuses wait on tending. Nothing decays; pay when you choose." };
  const view = buildingView(owner, b);
  const charges = Math.min(view.capacity, Number(st.rested_charges) + 1);
  run("UPDATE awokin_home_state SET rested_charges = ?, last_rest_at = ? WHERE awakened_id = ?", charges, Date.now(), awakenedId);
  // Recovery: field HP mends twice as fast at home (KEEPER +4 a rest).
  run("UPDATE field_placements SET hp = MIN(COALESCE(hp, 10) + 4, 20) WHERE awakened_id = ? AND owner_key = ?", awakenedId, owner);
  const hp = one("SELECT hp FROM field_placements WHERE awakened_id = ? AND owner_key = ?", awakenedId, owner);
  return { ok: true as const, restedCharges: charges, hp: hp?.hp ?? null };
}
export function spendRested(owner: string, awakenedId: number) {
  const st = one("SELECT rested_charges AS c FROM awokin_home_state WHERE awakened_id = ?", awakenedId);
  if (!ownAwokin(owner, awakenedId) || !st || Number(st.c) <= 0)
    return { ok: false as const, reason: "No rested charge stands to spend." };
  run("UPDATE awokin_home_state SET rested_charges = rested_charges - 1 WHERE awakened_id = ?", awakenedId);
  run("UPDATE awakened SET experience = experience + ? WHERE id = ?", RESTED_XP, awakenedId);
  const xp = one("SELECT experience AS xp FROM awakened WHERE id = ?", awakenedId);
  return { ok: true as const, xp: xp?.xp, restedCharges: Number(st.c) - 1 };
}
export function payUpkeep(owner: string, buildingId: number) {
  settleBuild(owner);
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  const view = buildingView(owner, b);
  const p = purse(owner);
  if (p.wood < view.upkeepCost.wood || p.stone < view.upkeepCost.stone)
    return { ok: false as const, reason: `Upkeep wants ${view.upkeepCost.wood} wood and ${view.upkeepCost.stone} stone.` };
  addRes(owner, -view.upkeepCost.wood, -view.upkeepCost.stone);
  const until = Math.max(Date.now(), Number(b.upkeep_paid_until)) + UPKEEP_PERIOD_MS;
  run("UPDATE snap_buildings SET upkeep_paid_until = ? WHERE id = ?", until, buildingId);
  return { ok: true as const, upkeepPaidUntil: until, purse: purse(owner) };
}
export function homeStore(owner: string, buildingId: number, wood: number, stone: number, deposit: boolean) {
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  wood = Math.max(0, Math.floor(wood)); stone = Math.max(0, Math.floor(stone));
  if (deposit) {
    const p = purse(owner);
    if (p.wood < wood || p.stone < stone) return { ok: false as const, reason: "Your purse does not hold that much." };
    addRes(owner, -wood, -stone);
    run("UPDATE snap_buildings SET store_wood = store_wood + ?, store_stone = store_stone + ? WHERE id = ?", wood, stone, buildingId);
  } else {
    if (Number(b.store_wood) < wood || Number(b.store_stone) < stone) return { ok: false as const, reason: "The home store does not hold that much." };
    run("UPDATE snap_buildings SET store_wood = store_wood - ?, store_stone = store_stone - ? WHERE id = ?", wood, stone, buildingId);
    addRes(owner, wood, stone);
  }
  return { ok: true as const, purse: purse(owner) };
}
export function nameBuilding(owner: string, buildingId: number, name: string) {
  run("UPDATE snap_buildings SET name = ? WHERE id = ? AND owner_key = ?", name.slice(0, 60), buildingId, owner);
  return { ok: true as const };
}

/* ── shrine, forest, quarry, mail ──────────────────────── */
export function transmute(owner: string, shrineId: number, dark: number, output: "wood" | "stone") {
  settleBuild(owner);
  const shrine = one("SELECT * FROM snap_pieces WHERE id = ? AND owner_key = ? AND kind = 'alchemy-shrine' AND state = 'standing'", shrineId, owner);
  if (!shrine) return { ok: false as const, reason: "Transmutation is done at an alchemy shrine — none stands there." };
  dark = Math.floor(dark);
  if (dark < TRANSMUTE.dark) return { ok: false as const, reason: `The shrine takes at least ${TRANSMUTE.dark} dark matter at a working.` };
  const held = purse(owner).darkMatter;
  if (held < dark) return { ok: false as const, reason: `You hold ${held} dark matter.` };
  const amount = Math.floor((dark / TRANSMUTE.dark) * (output === "wood" ? TRANSMUTE.wood : TRANSMUTE.stone));
  run("UPDATE tender_progress SET shadow_matter = shadow_matter - ? WHERE owner_key = ?", dark, owner);
  const now = Date.now();
  const r = run("INSERT INTO transmute_jobs (owner_key, shrine_id, dark, output, amount, ready_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    owner, shrineId, dark, output, amount, now + dark * WORK_MS_PER_COST / 2, now);
  return { ok: true as const, jobId: Number(r.lastInsertRowid), amount, output, purse: purse(owner) };
}
export function plantForest(owner: string, i: number, j: number, awakenedId?: number | null) {
  settleBuild(owner);
  const tile = ownerTileOf(owner, i, j);
  if (!tile) return { ok: false as const, reason: "That ground is not your land." };
  if (!isClaimed(owner, tile)) return { ok: false as const, reason: `Territory ${tile.q},${tile.r} stands ${claimedCount(owner, tile)}/289 claimed — forests plant on claimed ground.` };
  if (one("SELECT id FROM snap_trees WHERE owner_key = ? AND col_i = ? AND col_j = ? AND state != 'felled'", owner, i, j))
    return { ok: false as const, reason: "A tree already grows there." };
  const now = Date.now();
  const r = run("INSERT INTO snap_trees (owner_key, col_i, col_j, tile_id, planted_at, mature_at) VALUES (?, ?, ?, ?, ?, ?)",
    owner, i, j, tile.id, now, now + TREE_GROW_MS);
  return { ok: true as const, treeId: Number(r.lastInsertRowid), matureAt: now + TREE_GROW_MS, planterId: awakenedId ?? fieldedBuilder(owner) };
}
export function cutForest(owner: string, treeId: number, awakenedId?: number | null) {
  settleBuild(owner);
  const t = one("SELECT * FROM snap_trees WHERE id = ? AND owner_key = ?", treeId, owner);
  if (!t || t.state === "felled") return { ok: false as const, reason: "No such tree of yours." };
  if (Date.now() < Number(t.mature_at))
    return { ok: false as const, reason: "That tree still grows — only fully grown trees are cut." };
  if (t.state === "cutting") return { ok: false as const, reason: "That tree is already being cut." };
  run("UPDATE snap_trees SET state = 'cutting', cut_ready_at = ?, cutter_id = ? WHERE id = ?",
    Date.now() + 30000, awakenedId ?? fieldedBuilder(owner), treeId);
  return { ok: true as const, treeId, yieldWood: homeYield(owner, t.tile_id, TREE_WOOD_YIELD) };
}
export function quarry(owner: string, i: number, j: number, awakenedId?: number | null) {
  settleBuild(owner);
  const tile = ownerTileOf(owner, i, j);
  if (!tile) return { ok: false as const, reason: "That ground is not your land." };
  if (!isClaimed(owner, tile)) return { ok: false as const, reason: `Territory ${tile.q},${tile.r} stands ${claimedCount(owner, tile)}/289 claimed — quarrying waits on the full claim.` };
  const c = one("SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, tile.id, i, j);
  if (!c || Number(c.o) <= -2) return { ok: false as const, reason: "That column stands at the digging floor — no stone to quarry there." };
  const now = Date.now();
  const r = run("INSERT INTO quarry_jobs (owner_key, tile_id, col_i, col_j, awakened_id, ready_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    owner, tile.id, i, j, awakenedId ?? fieldedBuilder(owner), now + 30000, now);
  return { ok: true as const, jobId: Number(r.lastInsertRowid), yieldStone: homeYield(owner, tile.id, QUARRY_STONE_YIELD) };
}
export function sendResourceMail(owner: string, toName: string, wood: number, stone: number, note: string) {
  settleBuild(owner);
  wood = Math.max(0, Math.floor(wood)); stone = Math.max(0, Math.floor(stone));
  if (!wood && !stone) return { ok: false as const, reason: "Mail carries wood, stone, or both." };
  const tender = one("SELECT id, tender_name AS name FROM tenders WHERE LOWER(tender_name) = LOWER(?)", toName.trim());
  if (!tender) return { ok: false as const, reason: `No Tender named ${toName} stands in the book.` };
  const receiver = `tender:${tender.id}`;
  if (receiver === owner) return { ok: false as const, reason: "Mail to yourself would only move your own purse." };
  const p = purse(owner);
  if (p.wood < wood || p.stone < stone) return { ok: false as const, reason: "Your purse does not hold that much." };
  // One transaction: sender debited and the letter stands, or neither.
  sqlite.transaction(() => {
    addRes(owner, -wood, -stone);
    run("INSERT INTO resource_mail (sender_key, receiver_key, wood, stone, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      owner, receiver, wood, stone, note.slice(0, 200), Date.now());
    run("INSERT INTO friend_messages (sender_key, receiver_key, text, created_at) VALUES (?, ?, ?, ?)",
      owner, receiver, `Sent you ${wood} wood and ${stone} stone by mail.${note ? " " + note.slice(0, 200) : ""}`, Date.now());
  })();
  return { ok: true as const, to: tender.name, purse: purse(owner) };
}
export function claimResourceMail(owner: string, mailId: number) {
  const m = one("SELECT * FROM resource_mail WHERE id = ? AND receiver_key = ?", mailId, owner);
  if (!m) return { ok: false as const, reason: "No such letter in your mail." };
  if (m.claimed_at) return { ok: false as const, reason: "That letter was already claimed." };
  let claimed = false;
  sqlite.transaction(() => {
    const r = run("UPDATE resource_mail SET claimed_at = ? WHERE id = ? AND claimed_at IS NULL", Date.now(), mailId);
    if (r.changes === 1) { addRes(owner, Number(m.wood), Number(m.stone)); claimed = true; }
  })();
  if (!claimed) return { ok: false as const, reason: "That letter was already claimed." };
  return { ok: true as const, wood: m.wood, stone: m.stone, purse: purse(owner) };
}
