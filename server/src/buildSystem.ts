/**
 * THE BUILD SYSTEM, FIRST PUSH (Nigel, 2026-12-26) — snap-together
 * pieces for the 3D game only, wood/stone resources, alchemy-shrine
 * transmutation, planted forests, resource mail, fully-claimed
 * territory gate, flat foundations stepped underneath, homes with
 * assignment by build size, doors Awokin open for houses they are
 * assigned to or permitted in, grind + upkeep as active tending
 * (never absence punishment — anti-Duolingo law stands).
 *
 * STRUCTURAL SUPPORT (Nigel, 2026-12-26 21:09, refined 22:18
 * with the obey-physics colours): foundational coverage grades
 * stability GREEN / YELLOW / RED instead of a flat refusal.
 * A ceiling needs a wall or another ceiling to attach to; a
 * foundation supports two tiles out from its base at wall-
 * bearing strength. RED can be placed, but no wall will be
 * supported on top of red; YELLOW and GREEN support walls.
 * Each floor up from the terrain reduces stability by 1 step.
 * Grammar (stated for Nigel's correction): stability steps =
 * 4 - tilesOutFromFoundationBase - (level - 1), floored at 0;
 * >=3 GREEN, 2 YELLOW, <=1 RED. So ground floor: on/1-out
 * GREEN, 2-out YELLOW, 3-out RED; each floor up shifts one
 * step weaker. Attachment must still trace to the foundation
 * (no floating ring of ceilings); demolishing a piece that
 * would orphan others, or drop a wall's footing to red,
 * refuses and says what it holds up.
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

// Nigel, 2026-12-26 22:54: 3 foundation edges = 1 territory
// edge. A territory edge spans 9 columns (the side of the
// 17-across hex patch: 9 columns along the edge), so one
// foundation edge is 3 columns exactly.
export const CELL_COLUMNS = 3; // foundation cell side, column units
export const TERRITORY_EDGE_COLUMNS = 9;
export const SKINS = [
  "dark-gothic", "mossy-rootbound", "sunbaked-terracotta",
  "pagoda-lacquer", "frost-pale", "ember-obsidian",
] as const;
export type Skin = (typeof SKINS)[number];

export const PIECE_COSTS: Record<string, { wood: number; stone: number }> = {
  // KEEPER measures from the loop sheets, Nigel to price.
  "foundation-square": { wood: 0, stone: 12 },
  "foundation-triangle": { wood: 0, stone: 6 },
  // Thick foundation materials (Nigel, 2026-12-28: stone or
  // brick, or planks). Stone kinds above are the stone slab;
  // brick and plank are their own pieces, KEEPER measures.
  "foundation-square-brick": { wood: 2, stone: 10 },
  "foundation-square-plank": { wood: 12, stone: 0 },
  "foundation-triangle-brick": { wood: 1, stone: 5 },
  "foundation-triangle-plank": { wood: 6, stone: 0 },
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
  // Added for the Champions Hall composed of snap pieces
  // (Nigel, 2026-12-27) — kit pieces, KEEPER measures to price.
  "roof-spire-shingle": { wood: 16, stone: 6 },
  "root-tendril": { wood: 6, stone: 0 },
  // Round rooms from 6 triangles (Nigel, 2026-12-27: "we can
  // make 'round' rooms with 6 triangles"): six equilateral
  // triangle cells meeting at a centre hub make a hexagonal
  // room; wall/window/door pieces stand on its 6 outer edges,
  // corner posts on its 6 corners, triangle floors cap it.
  // rot 0..5 names the sector/edge/corner around the hub cell.
  // KEEPER measures, Nigel to price.
  "foundation-triangle-round": { wood: 0, stone: 5 },
  // Equilateral triangle foundation as its OWN piece (Nigel,
  // 2026-12-28: "i want the equaladeral foundation to be its
  // own piece as well that can be combined with others") —
  // same sector geometry as the round-room triangle (hub to
  // two corners, every edge one wall panel long), stone/
  // brick/plank, rot 0..5 in 60-degree steps. Six around a
  // hub make a hexagon, two a diamond, three a trapezoid;
  // walls stand on ANY of its three edges (outer edge rot
  // 0..5, radial edges rot 6..11), floor and roof follow.
  // KEEPER measures, Nigel to price.
  "foundation-eq-triangle": { wood: 0, stone: 5 },
  "foundation-eq-triangle-brick": { wood: 1, stone: 4 },
  "foundation-eq-triangle-plank": { wood: 5, stone: 0 },
  "wall-eq-triangle": { wood: 2, stone: 7 },
  "window-eq-triangle": { wood: 4, stone: 5 },
  "door-eq-triangle": { wood: 6, stone: 5 },
  "floor-eq-triangle": { wood: 4, stone: 0 },
  "roof-eq-triangle-shingle": { wood: 5, stone: 0 },
  "roof-eq-triangle-stone": { wood: 0, stone: 6 },
  "wall-triangle-round": { wood: 2, stone: 7 },
  "window-triangle-round": { wood: 4, stone: 5 },
  "door-triangle-round": { wood: 6, stone: 5 },
  "corner-post-triangle-round": { wood: 2, stone: 2 },
  "floor-triangle-round": { wood: 4, stone: 0 },
  // The traction-city drum the Hall stands in, and the pieces
  // its form wants: stone steps, diagonal corbel timbers.
  "foundation-drum-round": { wood: 0, stone: 60 },
  steps: { wood: 0, stone: 8 },
  corbel: { wood: 3, stone: 0 },
  // Furniture & crafting tables (Nigel, 2026-12-27: "each house
  // is a hall of heroes... different levels of rooms and
  // functionality based on the furniture and crafting tables
  // inside"). A contents piece grants its function to the house
  // it stands in — see HOUSE_FUNCTIONS, the one reckoning.
  // KEEPER measures, Nigel to price.
  hearth: { wood: 6, stone: 10 },
  "attunement-shrine": { wood: 8, stone: 12 },
  "awokin-forge": { wood: 10, stone: 16 },
  "storage-chest": { wood: 8, stone: 2 },
  mailbox: { wood: 5, stone: 2 },
  // Gap pieces vs the modern survival-crafter list (Nigel,
  // 2026-12-28 11:31: "fill the gaps in our system with what
  // we are missing from that list"). KEEPER measures, Nigel
  // to price. Grammar: edge pieces stand on cell edges like
  // walls; cell pieces stand in the cell; hatch/glass cap a
  // cell like a floor; roof trim caps a roof; pillar/dock
  // are foundation variants on the same claimed-land law.
  stairs: { wood: 10, stone: 2 }, "spiral-stairs": { wood: 14, stone: 2 },
  ladder: { wood: 4, stone: 0 }, ramp: { wood: 8, stone: 2 },
  "half-wall": { wood: 1, stone: 4 }, "low-wall": { wood: 3, stone: 1 },
  "beam-horizontal": { wood: 4, stone: 0 }, "beam-vertical": { wood: 3, stone: 1 },
  "beam-diagonal": { wood: 3, stone: 0 }, gate: { wood: 10, stone: 4 },
  "double-door": { wood: 12, stone: 6 }, "floor-hatch": { wood: 6, stone: 0 },
  chimney: { wood: 2, stone: 14 }, balcony: { wood: 8, stone: 2 },
  awning: { wood: 5, stone: 0 }, "arch-wall": { wood: 2, stone: 9 },
  "gable-end": { wood: 1, stone: 5 }, "roof-ridge-cap": { wood: 3, stone: 1 },
  "roof-valley": { wood: 3, stone: 1 }, "roof-corner": { wood: 3, stone: 1 },
  dormer: { wood: 6, stone: 4 }, "palisade-wall": { wood: 12, stone: 0 },
  "spike-wall": { wood: 10, stone: 2 }, barricade: { wood: 6, stone: 2 },
  "crenellated-wall": { wood: 2, stone: 12 }, portcullis: { wood: 8, stone: 8 },
  "watchtower-platform": { wood: 12, stone: 6 },
  "foundation-pillar": { wood: 4, stone: 10 }, "foundation-dock": { wood: 10, stone: 4 },
  "glass-floor": { wood: 4, stone: 6 },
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
    builder_id INTEGER, door_open INTEGER NOT NULL DEFAULT 0, work_done INTEGER NOT NULL DEFAULT 0,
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
  CREATE TABLE IF NOT EXISTS flatten_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL,
    mode TEXT NOT NULL, datum_eighths INTEGER NOT NULL,
    columns_json TEXT NOT NULL, work_eighths INTEGER NOT NULL,
    applied_eighths INTEGER NOT NULL DEFAULT 0,
    stone_escrow INTEGER NOT NULL DEFAULT 0,
    builder_id INTEGER, state TEXT NOT NULL DEFAULT 'working',
    created_at INTEGER NOT NULL, ready_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS quarry_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL, tile_id INTEGER NOT NULL,
    col_i INTEGER NOT NULL, col_j INTEGER NOT NULL, awakened_id INTEGER,
    state TEXT NOT NULL DEFAULT 'working', ready_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
  `);
  // Hall of Champions designation (Nigel, 2026-12-27): the
  // Tender marks any house as chief; one per Tender.
  const cols = sqlite.prepare("PRAGMA table_info(snap_buildings)").all() as Row[];
  if (!cols.some((c) => c.name === "hall_chief"))
    sqlite.exec("ALTER TABLE snap_buildings ADD COLUMN hall_chief INTEGER NOT NULL DEFAULT 0");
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
export const DRUM_RADIUS_CELLS = 2.3; // round drum foundation radius, build cells
export function footprintColumns(kind: string, gx: number, gy: number, rot: number) {
  const x0 = gx * CELL_COLUMNS, y0 = gy * CELL_COLUMNS;
  const cols: { i: number; j: number }[] = [];
  if (kind === "foundation-triangle-round" || kind.startsWith("foundation-eq-triangle") || kind === "foundation-drum-round") {
    // Hub at the cell centre. A round triangle is the equilateral
    // sector hub -> corner rot -> corner rot+1 (corners on the
    // circle of radius one cell at 60-degree steps); six of them
    // meet at the hub with no gap and no overlap. The drum is
    // the disc of DRUM_RADIUS_CELLS around the same hub.
    const hx = x0 + CELL_COLUMNS / 2, hy = y0 + CELL_COLUMNS / 2;
    const R = kind === "foundation-drum-round" ? DRUM_RADIUS_CELLS * CELL_COLUMNS : CELL_COLUMNS;
    const jMin = Math.floor((hy - R) / SQRT3_2) - 1, jMax = Math.ceil((hy + R) / SQRT3_2) + 1;
    for (let j = jMin; j <= jMax; j++) {
      const y = SQRT3_2 * j;
      const iMin = Math.floor(hx - R - j / 2) - 1, iMax = Math.ceil(hx + R - j / 2) + 1;
      for (let i = iMin; i <= iMax; i++) {
        const x = i + j / 2, dx = x - hx, dy = y - hy;
        if (dx * dx + dy * dy > R * R) continue;
        if (kind === "foundation-triangle-round" || kind.startsWith("foundation-eq-triangle")) {
          let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI * 2;
          if (Math.floor(a / (Math.PI / 3)) !== ((rot % 6) + 6) % 6) continue;
        }
        cols.push({ i, j });
      }
    }
    return cols;
  }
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
const VERTICAL = ["wall", "door", "window", "corner-post",
  "wall-triangle-round", "door-triangle-round", "window-triangle-round", "corner-post-triangle-round",
  "wall-eq-triangle", "door-eq-triangle", "window-eq-triangle",
  // Gap edge pieces stand on edges exactly as walls do.
  "half-wall", "low-wall", "arch-wall", "gable-end", "gate", "double-door",
  "palisade-wall", "spike-wall", "barricade", "crenellated-wall", "portcullis",
  "ladder", "beam-vertical"];
/** Square cell-edge pieces sharing one physical edge slot. */
export const EDGE_KINDS = ["wall", "door", "window", "half-wall", "low-wall",
  "arch-wall", "gable-end", "gate", "double-door", "palisade-wall",
  "spike-wall", "barricade", "crenellated-wall", "portcullis", "ladder"];
const ROOF_TRIM = ["roof-ridge-cap", "roof-valley", "roof-corner"];
const isRoundVertical = (kind: string) => kind.endsWith("-triangle-round") && VERTICAL.includes(kind);
const isEqVertical = (kind: string) => kind.endsWith("-eq-triangle") && VERTICAL.includes(kind);
const isPost = (kind: string) => kind === "corner-post" || kind === "corner-post-triangle-round" || kind === "beam-vertical";
const isCeiling = (kind: string) => kind === "floor" || kind === "floor-hatch" || kind === "glass-floor" || kind === "floor-triangle-round" || kind === "floor-eq-triangle" || kind.startsWith("roof");
type PieceLike = { id?: number; kind: string; gx: number; gy: number; level: number; rot: number };
const asPiece = (p: Row): PieceLike => ({ id: p.id, kind: p.kind, gx: Number(p.gx), gy: Number(p.gy), level: Number(p.level), rot: Number(p.rot) });
/** Wall segment endpoints in cell units; square rot 0/1/2/3 =
 *  north/east/south/west edge. A round-triangle wall stands on
 *  outer edge rot of the hexagonal room whose hub is the cell
 *  centre: endpoints are hub + corner rot and hub + corner
 *  rot+1, corners one cell out at 60-degree steps. */
const roundCorner = (gx: number, gy: number, k: number): [number, number] => {
  const a = ((k % 6) + 6) % 6 * Math.PI / 3;
  return [gx + 0.5 + Math.cos(a), gy + 0.5 + Math.sin(a)];
};
function wallSegment(p: PieceLike): [number, number][] {
  const { gx, gy, rot } = p;
  if (isRoundVertical(p.kind)) return [roundCorner(gx, gy, rot), roundCorner(gx, gy, rot + 1)];
  if (isEqVertical(p.kind)) return rot < 6
    ? [roundCorner(gx, gy, rot), roundCorner(gx, gy, rot + 1)]   // outer edge
    : [[gx + 0.5, gy + 0.5], roundCorner(gx, gy, rot - 6)];      // radial edge hub->corner
  return rot === 0 ? [[gx, gy + 1], [gx + 1, gy + 1]]
    : rot === 1 ? [[gx + 1, gy], [gx + 1, gy + 1]]
    : rot === 2 ? [[gx, gy], [gx + 1, gy]]
    : [[gx, gy], [gx, gy + 1]];
}
const postPoint = (p: PieceLike): [number, number] =>
  p.kind === "corner-post-triangle-round" ? roundCorner(p.gx, p.gy, p.rot)
  : [p.gx + (p.rot === 1 || p.rot === 2 ? 1 : 0), p.gy + (p.rot === 0 || p.rot === 1 ? 1 : 0)];
const segKey = (s: [number, number][]) => s.map((q) => q.map((v) => Math.round(v * 1000)).join(",")).sort().join("|");
const cellEdgeKeys = (gx: number, gy: number) => [0, 1, 2, 3].map((rot) => segKey(wallSegment({ kind: "wall", gx, gy, level: 0, rot })));
/** Cells a piece stands over: a wall's edge is shared by two cells,
 *  a corner post's point by four — coverage reads the nearer cell. */
function cellsUnder(p: PieceLike): [number, number][] {
  if (isRoundVertical(p.kind) || isEqVertical(p.kind) || p.kind === "floor-triangle-round" || p.kind === "floor-eq-triangle" || p.kind.startsWith("roof-eq-triangle")) return [[p.gx, p.gy]];
  if (p.kind === "corner-post" || p.kind === "beam-vertical") {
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
  const ptsA = isPost(a.kind) ? [postPoint(a)] : wallSegment(a);
  const ptsB = isPost(b.kind) ? [postPoint(b)] : wallSegment(b);
  return ptsA.some(([x, y]) => ptsB.some(([u, v]) => Math.abs(x - u) < 1e-6 && Math.abs(y - v) < 1e-6));
}
/** What holds this piece up, given the already-supported pieces —
 *  or null when nothing does. Coverage is checked by the caller. */
function attachmentVia(p: PieceLike, supported: PieceLike[], foundationCells: [number, number][]): string | null {
  if (p.kind.startsWith("foundation")) return "its own foundation base";
  if (p.kind === "alchemy-shrine" || p.kind === "root-tendril" || p.kind === "steps") return "its own ground";
  if (p.kind === "steps") return "its own ground";
  if (p.kind === "corbel") {
    // A diagonal bracket: it must bite a supported wall of its
    // own cell at its level or the level below.
    return supported.some((s) => VERTICAL.includes(s.kind) && !isPost(s.kind)
      && s.gx === p.gx && s.gy === p.gy && (s.level === p.level || s.level === p.level - 1))
      ? "bites a supported wall" : null;
  }
  if (ROOF_TRIM.includes(p.kind)) {
    // Roof trim seals a roof junction: it caps a supported
    // roof piece of the same cell and level, never thin air.
    return supported.some((s) => s.kind.startsWith("roof") && !ROOF_TRIM.includes(s.kind)
      && s.gx === p.gx && s.gy === p.gy && s.level === p.level)
      ? "caps a supported roof" : null;
  }
  if (p.kind === "awning" || p.kind === "balcony") {
    // Both hang on a wall face: a supported wall/door/window
    // on the same edge at the same level carries them.
    return supported.some((s) => ["wall", "door", "window", "gate", "double-door"].includes(s.kind)
      && s.gx === p.gx && s.gy === p.gy && s.level === p.level && s.rot === p.rot)
      ? "hangs on a supported wall" : null;
  }
  if (p.kind === "dormer") {
    return supported.some((s) => s.kind.startsWith("roof") && !ROOF_TRIM.includes(s.kind)
      && s.gx === p.gx && s.gy === p.gy && s.level === p.level)
      ? "stands in a supported roof face" : null;
  }
  if (isCeiling(p.kind)) {
    if (p.kind === "floor-eq-triangle" || p.kind.startsWith("roof-eq-triangle")) {
      for (const s of supported) {
        if (isEqVertical(s.kind) && s.gx === p.gx && s.gy === p.gy
          && s.level === p.level && s.rot === p.rot) return "attaches to the equilateral wall";
        if ((s.kind === "floor-eq-triangle" || s.kind.startsWith("roof-eq-triangle") || s.kind === "floor-triangle-round")
          && s.gx === p.gx && s.gy === p.gy && s.level === p.level && s.id !== p.id)
          return "attaches to another equilateral ceiling";
      }
      return null;
    }
    if (p.kind === "floor-triangle-round") {
      // Caps one sector: attaches to that sector's outer wall,
      // or to a neighbouring sector floor of the same hub.
      for (const s of supported) {
        if (isRoundVertical(s.kind) && !isPost(s.kind) && s.gx === p.gx && s.gy === p.gy
          && s.level === p.level && s.rot === p.rot) return "attaches to the round wall";
        if (s.kind === "floor-triangle-round" && s.gx === p.gx && s.gy === p.gy
          && s.level === p.level && s.id !== p.id) return "attaches to another round floor";
      }
      return null;
    }
    if (p.kind === "roof-spire-shingle") {
      // A spire centred on the hub caps a round room: it stands
      // on the ring of round walls at its level.
      if (supported.some((s) => isRoundVertical(s.kind) && !isPost(s.kind)
        && s.gx === p.gx && s.gy === p.gy && s.level === p.level)) return "stands on the round wall ring";
    }
    const edges = cellEdgeKeys(p.gx, p.gy);
    for (const s of supported) {
      if (VERTICAL.includes(s.kind) && !isPost(s.kind) && s.level === p.level
        && edges.includes(segKey(wallSegment(s)))) return "attaches to a wall";
      if (isCeiling(s.kind) && s.level === p.level && s.id !== p.id
        && Math.abs(s.gx - p.gx) + Math.abs(s.gy - p.gy) === 1) return "attaches to another ceiling";
      if (isCeiling(s.kind) && s.level === p.level && s.gx === p.gx && s.gy === p.gy && s.rot !== p.rot)
        return "attaches to another ceiling";
      // A beam across the cell carries a ceiling at its level:
      // the beam's top is the ceiling plane.
      if ((s.kind === "beam-horizontal" || s.kind === "beam-diagonal")
        && s.level === p.level && s.gx === p.gx && s.gy === p.gy)
        return "attaches to a beam";
    }
    return null;
  }
  if (VERTICAL.includes(p.kind)) {
    if (p.level === 1 && cellsUnder(p).some(([cx, cy]) => foundationCells.some(([fx, fy]) => fx === cx && fy === cy)))
      return "stands on the foundation";
    for (const s of supported) {
      if (isCeiling(s.kind) && s.level === p.level - 1) {
        if (isRoundVertical(p.kind) && s.kind === "floor-triangle-round"
          && s.gx === p.gx && s.gy === p.gy && (isPost(p.kind) || s.rot === p.rot))
          return "stands on a supported round floor";
        if (isEqVertical(p.kind) && s.kind === "floor-eq-triangle"
          && s.gx === p.gx && s.gy === p.gy && (p.rot === s.rot || p.rot === s.rot + 6 || p.rot === s.rot + 7))
          return "stands on a supported equilateral floor";
        if (isPost(p.kind)) {
          const [px, py] = postPoint(p);
          if (px >= s.gx && px <= s.gx + 1 && py >= s.gy && py <= s.gy + 1) return "stands on a supported ceiling";
        } else if (!isRoundVertical(p.kind) && !isEqVertical(p.kind) && cellEdgeKeys(s.gx, s.gy).includes(segKey(wallSegment(p)))) return "stands on a supported ceiling edge";
      }
      if (VERTICAL.includes(s.kind) && s.id !== p.id) {
        // Stacked on the same segment/point one level down, or
        // attached side-to-side at the same level (shared corner).
        const stacked = s.level === p.level - 1 && (isPost(p.kind) || isPost(s.kind)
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
/** Fixpoint: foundations seed groundedness; a piece joins when
 *  something already grounded holds it — at ANY distance, since
 *  distance now grades colour instead of refusing. Ordered
 *  (ghost) pieces count: a wall ordered a breath ago can carry
 *  the roof ordered next. */
function supportedPieces(pieces: PieceLike[]): PieceLike[] {
  const foundationCells = pieces.filter((p) => p.kind.startsWith("foundation"))
    .map((p) => [p.gx, p.gy] as [number, number]);
  const supported = pieces.filter((p) => p.kind.startsWith("foundation") || p.kind === "alchemy-shrine" || p.kind === "root-tendril" || p.kind === "steps");
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of pieces) {
      if (supported.includes(p)) continue;
      if (attachmentVia(p, supported, foundationCells)) { supported.push(p); grew = true; }
    }
  }
  return supported;
}
export type StabilityColour = "green" | "yellow" | "red";
/** Stability steps: 4 - tiles out - floors above the first.
 *  >=3 green (high coverage), 2 yellow, <=1 red (placeable,
 *  but no wall stands on red). Each floor up is -1 (Nigel). */
export function stabilityOf(distanceTiles: number, level: number): { steps: number; colour: StabilityColour } {
  const steps = Math.max(0, 4 - distanceTiles - Math.max(0, level - 1));
  return { steps, colour: steps >= 3 ? "green" : steps === 2 ? "yellow" : "red" };
}
function pieceStability(p: PieceLike, foundationCells: [number, number][]) {
  if (p.kind.startsWith("foundation") || p.kind === "alchemy-shrine" || p.kind === "root-tendril" || p.kind === "steps")
    return { distanceTiles: 0, steps: 4, colour: "green" as StabilityColour };
  const d = foundationCells.length ? tilesOut(p, foundationCells) : 99;
  return { distanceTiles: d, ...stabilityOf(d, p.level) };
}
/** The piece a vertical directly stands on (ceiling edge below,
 *  or the wall/post stacked below) — the footing whose colour
 *  decides whether a wall may stand there. */
function footingPiece(p: PieceLike, pieces: PieceLike[]): PieceLike | null {
  if (!VERTICAL.includes(p.kind) || p.level <= 1) return null;
  for (const s of pieces) {
    if (s.id === p.id) continue;
    if (isCeiling(s.kind) && s.level === p.level - 1) {
      if (isRoundVertical(p.kind) && s.kind === "floor-triangle-round"
        && s.gx === p.gx && s.gy === p.gy && (isPost(p.kind) || s.rot === p.rot)) return s;
      if (isEqVertical(p.kind) && s.kind === "floor-eq-triangle"
        && s.gx === p.gx && s.gy === p.gy && (p.rot === s.rot || p.rot === s.rot + 6 || p.rot === s.rot + 7)) return s;
      if (isPost(p.kind)) {
        const [px, py] = postPoint(p);
        if (px >= s.gx && px <= s.gx + 1 && py >= s.gy && py <= s.gy + 1) return s;
      } else if (!isRoundVertical(p.kind) && !isEqVertical(p.kind) && cellEdgeKeys(s.gx, s.gy).includes(segKey(wallSegment(p)))) return s;
    }
    if (VERTICAL.includes(s.kind) && s.level === p.level - 1) {
      const stacked = (isPost(p.kind) || isPost(s.kind))
        ? p.gx === s.gx && p.gy === s.gy && p.rot === s.rot && p.kind === s.kind
        : segKey(wallSegment(p)) === segKey(wallSegment(s));
      if (stacked) return s;
    }
  }
  return null;
}
export interface Support {
  ok: boolean; verdict: "supported" | "nothing-to-attach" | "no-foundation" | "red-footing";
  colour: StabilityColour; stability: number;
  distanceTiles: number | null; via?: string; reason?: string;
}
export function supportVerdict(candidate: PieceLike, buildingPieces: PieceLike[]): Support {
  if (candidate.kind.startsWith("foundation") || candidate.kind === "alchemy-shrine" || candidate.kind === "root-tendril" || candidate.kind === "steps")
    return { ok: true, verdict: "supported", colour: "green", stability: 4, distanceTiles: 0, via: candidate.kind.startsWith("foundation") ? "its own foundation base" : "its own ground" };
  const foundationCells = buildingPieces.filter((p) => p.kind.startsWith("foundation"))
    .map((p) => [p.gx, p.gy] as [number, number]);
  if (!foundationCells.length)
    return { ok: false, verdict: "no-foundation", colour: "red", stability: 0, distanceTiles: null, reason: "That piece needs a foundation first." };
  const stab = pieceStability(candidate, foundationCells);
  const via = attachmentVia(candidate, supportedPieces(buildingPieces), foundationCells);
  if (!via)
    return { ok: false, verdict: "nothing-to-attach", colour: stab.colour, stability: stab.steps, distanceTiles: stab.distanceTiles,
      reason: isCeiling(candidate.kind)
        ? "Nothing to attach to — a ceiling needs a wall or another ceiling."
        : "Nothing to stand on or attach to." };
  // RED footing bears no wall on top (Nigel, obey colours).
  const footing = footingPiece(candidate, buildingPieces);
  if (footing && pieceStability(footing, foundationCells).colour === "red")
    return { ok: false, verdict: "red-footing", colour: stab.colour, stability: stab.steps, distanceTiles: stab.distanceTiles, via,
      reason: "Red stability — no wall will be supported on top of that. Extend the foundation or build closer in." };
  return { ok: true, verdict: "supported", colour: stab.colour, stability: stab.steps, distanceTiles: stab.distanceTiles, via };
}

export interface Quote {
  ok: boolean; reason?: string; wood: number; stone: number;
  /** Foundation only: purified columns the footprint touches
   *  (Nigel, 2026-12-26 22:23 — at least 3 to be placeable). */
  purifiedTouch?: number;
  fillEighths: number; datumEighths: number; gapEighths: number;
  territories: { tileId: number; q: number; r: number; claimed: number }[];
  footprint: { i: number; j: number; top: number; tileId: number }[];
  shortfall: { wood: number; stone: number };
  support: Support;
  buildingId?: number | null;
}
/** The building a piece attaches to when none is named: the one
 *  whose foundation actually supports it best (highest stability),
 *  so a ghost between two buildings reads the true verdict. */
export function bestBuildingFor(owner: string, kind: string, gx: number, gy: number, level: number, rot: number): number | null {
  let best: number | null = null, bestSteps = -1, nearest: number | null = null, nearestD = Infinity;
  for (const b of all("SELECT id FROM snap_buildings WHERE owner_key = ?", owner)) {
    const pieces = all("SELECT * FROM snap_pieces WHERE building_id = ?", b.id).map(asPiece);
    const fnd = pieces.filter((x) => x.kind.startsWith("foundation"));
    if (!fnd.length) continue;
    const d = Math.min(...fnd.map((x) => Math.max(Math.abs(x.gx - gx), Math.abs(x.gy - gy))));
    if (d < nearestD) { nearestD = d; nearest = Number(b.id); }
    const sup = supportVerdict({ kind, gx, gy, level, rot }, pieces);
    if (sup.ok && sup.stability > bestSteps) { bestSteps = sup.stability; best = Number(b.id); }
  }
  return best ?? nearest;
}
export function quotePiece(owner: string, kind: string, gx: number, gy: number, level: number, rot: number, buildingId?: number | null): Quote {
  const base = PIECE_COSTS[kind];
  const p = purse(owner);
  const empty: Quote = { ok: false, wood: 0, stone: 0, fillEighths: 0, datumEighths: 0, gapEighths: 0, territories: [], footprint: [], shortfall: { wood: 0, stone: 0 },
    support: { ok: false, verdict: "no-foundation", colour: "red", stability: 0, distanceTiles: null } };
  if (!base) return { ...empty, reason: `No such piece: ${kind}` };
  const rotMax = kind.endsWith("-eq-triangle") && VERTICAL.includes(kind) ? 11
    : kind.endsWith("-triangle-round") || kind.includes("-eq-triangle") ? 5
    : kind === "root-tendril" ? 7 : 3;
  if (rot < 0 || rot > rotMax) return { ...empty, reason: `That piece turns 0..${rotMax}, not ${rot}.` };
  const conflict = slotConflict(owner, kind, gx, gy, level, rot);
  if (conflict) return { ...empty, reason: conflict };
  const groundKind = kind.startsWith("foundation") || kind === "alchemy-shrine" || kind === "root-tendril" || kind === "steps";
  let footprint: Quote["footprint"] = [];
  let territories: Quote["territories"] = [];
  let fill = 0, datum = 0;
  let foundationPurifiedTouch: number | undefined;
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
    if (kind.startsWith("foundation")) {
      // A foundation must touch at least 3 purified territory
      // columns (Nigel, 2026-12-26 22:23). "Touch" counted as
      // footprint columns standing on purified ground: every
      // column of a claimed (uncursed, founded) territory is
      // purified ground; on a cursed territory only columns
      // cleansed column-by-column (purified = 1) count. Both
      // laws stand: the 289/289 claimed gate below already
      // implies a full footprint of purified columns, so this
      // bites first at the frontier and names the count.
      let purifiedTouch = 0;
      for (const c of footprint) {
        const t = byTile.get(c.tileId)!;
        if (isClaimed(owner, t)) { purifiedTouch++; continue; }
        const row = one("SELECT purified AS p FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, c.tileId, c.i, c.j);
        if (row?.p) purifiedTouch++;
      }
      if (purifiedTouch < 3)
        return { ...empty, territories, footprint, purifiedTouch,
          reason: `A foundation must touch at least 3 purified columns — that spot touches ${purifiedTouch}.` };
      foundationPurifiedTouch = purifiedTouch;
    }
    const unclaimed = territories.find((t) => t.claimed < 289);
    if (unclaimed) return { ...empty, territories, footprint, purifiedTouch: foundationPurifiedTouch, reason: `Territory ${unclaimed.q},${unclaimed.r} stands ${unclaimed.claimed}/289 claimed — a territory must be fully claimed to build on it.` };
    const highest = Math.max(...footprint.map((c) => c.top));
    const building = buildingId ? one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner) : undefined;
    datum = building ? Number(building.datum_eighths) : highest;
    if (highest > datum) return { ...empty, territories, footprint, datumEighths: datum, reason: "The ground there stands above this building's flat plane — mine it down, or start the foundation there as its own plane." };
    fill = footprint.reduce((s, c) => s + (datum - c.top), 0);
  } else {
    if (!buildingId) buildingId = bestBuildingFor(owner, kind, gx, gy, level, rot);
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
      gapEighths: 0, territories, footprint, support, buildingId,
      shortfall: { wood: Math.max(0, base.wood - p.wood), stone: Math.max(0, base.stone - p.stone) },
    };
  }
  const fillStone = Math.ceil((fill / 8) * FILL_STONE_PER_COLUMN_BRICK);
  const wood = base.wood, stone = base.stone + fillStone;
  return {
    ok: true, wood, stone, purifiedTouch: foundationPurifiedTouch,
    fillEighths: fill, datumEighths: datum,
    gapEighths: 0, territories, footprint,
    support: supportVerdict({ kind, gx, gy, level, rot }, []),
    shortfall: { wood: Math.max(0, wood - p.wood), stone: Math.max(0, stone - p.stone) },
  };
}

function slotConflict(owner: string, kind: string, gx: number, gy: number, level: number, rot: number): string | null {
  const pieces = all("SELECT * FROM snap_pieces WHERE owner_key = ? AND gx = ? AND gy = ? AND level = ?", owner, gx, gy, level);
  for (const pc of pieces) {
    if (kind.startsWith("foundation") && String(pc.kind).startsWith("foundation")) {
      const eqSector = (k: string) => k === "foundation-triangle-round" || k.startsWith("foundation-eq-triangle");
      if (eqSector(kind) && eqSector(String(pc.kind))) {
        if (Number(pc.rot) === rot) return "That equilateral triangle already stands there — six around the hub make a hexagon.";
      } else if (kind.startsWith("foundation-triangle") && String(pc.kind).startsWith("foundation-triangle") && !kind.includes("round") && !String(pc.kind).includes("round")) {
        if (Math.abs(rot - Number(pc.rot)) !== 2) return "That triangle half already stands there.";
      } else return "A foundation already stands in that cell.";
    }
    if (EDGE_KINDS.includes(kind) && EDGE_KINDS.includes(String(pc.kind)) && Number(pc.rot) === rot)
      return "That edge already carries a wall piece.";
    if (["awning", "balcony", "dormer"].includes(kind) && pc.kind === kind && Number(pc.rot) === rot)
      return `A ${kind} already hangs on that face.`;
    if (["floor", "floor-hatch", "glass-floor"].includes(kind)
      && ["floor", "floor-hatch", "glass-floor"].includes(String(pc.kind)))
      return "That cell already carries a floor piece.";
    if (ROOF_TRIM.includes(kind) && pc.kind === kind && Number(pc.rot) === rot)
      return "That roof trim already stands there.";
    if ((kind === "corner-post" || kind === "beam-vertical")
      && (pc.kind === "corner-post" || pc.kind === "beam-vertical") && Number(pc.rot) === rot)
      return "A post already stands on that corner.";
    if (isRoundVertical(kind) && !isPost(kind) && isRoundVertical(String(pc.kind)) && !isPost(String(pc.kind)) && Number(pc.rot) === rot)
      return "That round edge already carries a wall piece.";
    if (isEqVertical(kind) && isEqVertical(String(pc.kind)) && Number(pc.rot) === rot)
      return "That equilateral edge already carries a wall piece.";
    if (kind.startsWith("roof") && !ROOF_TRIM.includes(kind)
      && String(pc.kind).startsWith("roof") && !ROOF_TRIM.includes(String(pc.kind))) {
      if (!kind.includes("triangle") || !String(pc.kind).includes("triangle") || Number(pc.rot) === rot)
        return "A roof piece already covers that cell.";
    }
    if (kind === pc.kind && ["floor", "floor-triangle-round", "floor-eq-triangle", "alchemy-shrine", "nest", "corner-post", "corner-post-triangle-round", "roof-spire-shingle", "root-tendril", "steps", "corbel", "hearth", "attunement-shrine", "awokin-forge", "storage-chest", "mailbox",
      "stairs", "spiral-stairs", "ramp", "chimney", "beam-horizontal", "beam-diagonal", "watchtower-platform"].includes(kind) && Number(pc.rot) === rot)
      return `A ${kind} already stands there.`;
  }
  // The neighbouring cell's opposite edge is the same physical edge.
  if (EDGE_KINDS.includes(kind)) {
    const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot];
    const n = one(`SELECT id FROM snap_pieces WHERE owner_key = ? AND gx = ? AND gy = ? AND level = ? AND rot = ? AND kind IN (${EDGE_KINDS.map(() => "?").join(",")})`,
      owner, gx + d[0], gy + d[1], level, (rot + 2) % 4, ...EDGE_KINDS);
    if (n) return "That edge already carries a wall piece from the next cell.";
  }
  return null;
}

function fieldedBuilder(owner: string): number | null {
  const r = one("SELECT awakened_id AS id FROM field_placements WHERE owner_key = ? ORDER BY id LIMIT 1", owner);
  return r ? Number(r.id) : null;
}

/** Work units a piece wants: its escrowed cost points (KEEPER
 *  floor so a cheap piece still takes a visible act). */
export function pieceWorkTotal(p: Row): number {
  return Math.max(4, Number(p.cost_wood ?? 0) + Number(p.cost_stone ?? 0));
}
const cellToQR = (gx: number, gy: number) => {
  const x = (gx + 0.5) * CELL_COLUMNS, y = (gy + 0.5) * CELL_COLUMNS;
  const j = (2 * y) / Math.sqrt(3), i = x - j / 2;
  return { q: i / STEP, r: j / STEP };
};
/** Oldest standing build/flatten order a hand can work, with
 *  where to stand. Build pieces first (oldest), then flatten. */
export function buildWorkTarget(owner: string) {
  ensureBuildTables();
  const pc = one("SELECT * FROM snap_pieces WHERE owner_key = ? AND state = 'ordered' ORDER BY id LIMIT 1", owner);
  if (pc) return { kind: "build" as const, id: Number(pc.id), pieceKind: String(pc.kind),
    ...cellToQR(Number(pc.gx), Number(pc.gy)),
    workDone: Number(pc.work_done ?? 0), workTotal: pieceWorkTotal(pc) };
  const fo = one("SELECT * FROM flatten_orders WHERE owner_key = ? AND state = 'working' ORDER BY id LIMIT 1", owner);
  if (fo) {
    const cols = JSON.parse(fo.columns_json) as { i: number; j: number }[];
    const ci = cols.reduce((a, c) => a + c.i, 0) / Math.max(1, cols.length);
    const cj = cols.reduce((a, c) => a + c.j, 0) / Math.max(1, cols.length);
    return { kind: "flatten" as const, id: Number(fo.id), pieceKind: "flatten",
      q: ci / STEP, r: cj / STEP,
      workDone: Number(fo.applied_eighths), workTotal: Number(fo.work_eighths) };
  }
  return null;
}
/** A named Awokin does `units` of build/flatten work standing
 *  at the order. The ONLY road a piece rises or ground
 *  flattens. Returns what advanced, or null if no order. */
export function advanceBuildWork(owner: string, builderId: number, units: number) {
  ensureBuildTables();
  const t = buildWorkTarget(owner);
  if (!t || units <= 0) return null;
  if (t.kind === "build") {
    const pc = one("SELECT * FROM snap_pieces WHERE id = ?", t.id)!;
    const done = Math.min(t.workTotal, Number(pc.work_done ?? 0) + units);
    const standing = done >= t.workTotal;
    run("UPDATE snap_pieces SET work_done = ?, builder_id = ?, state = ? WHERE id = ?",
      done, builderId, standing ? "standing" : "ordered", t.id);
    return { ...t, workDone: done, complete: standing, advanced: units };
  }
  const applied = applyFlattenWork(owner, t.id, units);
  const fo = one("SELECT * FROM flatten_orders WHERE id = ?", t.id)!;
  run("UPDATE flatten_orders SET builder_id = ? WHERE id = ?", builderId, t.id);
  return { ...t, workDone: Number(fo.applied_eighths),
    complete: fo.state === "done", advanced: applied };
}
export function settleBuild(owner: string, now = Date.now()) {
  ensureBuildTables();
  // NO TIMER SETTLEMENT for build/flatten (Nigel, 2026-12-27:
  // "why do build and flatten run on their own timers?" — they
  // were a Keeper shortcut, wrong). Pieces and flatten orders
  // advance ONLY through advanceBuildWork, called by a named
  // Awokin standing at the work in the priority ladder.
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
      AND ABS(gx - ?) + ABS(gy - ?) <= 1 AND building_id IS NOT NULL LIMIT 1`, owner, a.gx, a.gy);
    if (adj) buildingId = Number(adj.b);
  }
  if (!a.kind.startsWith("foundation") && a.kind !== "alchemy-shrine" && a.kind !== "root-tendril" && a.kind !== "steps" && !buildingId)
    buildingId = bestBuildingFor(owner, a.kind, a.gx, a.gy, a.level, a.rot);
  // Structural support (foundational coverage, two tiles out,
  // ceiling/wall attachment) is judged in the quote below and
  // refuses there with its reason spoken.
  const q = quotePiece(owner, a.kind, a.gx, a.gy, a.level, a.rot, buildingId);
  if (a.kind === "alchemy-shrine" && !buildingId) {
    // Containment grammar: a contents piece counts for the house
    // it stands in/on (same building), and an alchemy shrine on
    // the ground beside a house (within one cell of its
    // foundation) counts for that house too.
    const adj = one(`SELECT building_id AS b FROM snap_pieces WHERE owner_key = ? AND kind LIKE 'foundation%'
      AND ABS(gx - ?) <= 1 AND ABS(gy - ?) <= 1 AND building_id IS NOT NULL LIMIT 1`, owner, a.gx, a.gy);
    if (adj) buildingId = Number(adj.b);
  }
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
    const rest = pieces.filter((p) => p.id !== pieceId);
    const before = new Set(supportedPieces(pieces).map((p) => p.id));
    const after = new Set(supportedPieces(rest).map((p) => p.id));
    const cellsBefore = pieces.filter((p) => p.kind.startsWith("foundation")).map((p) => [p.gx, p.gy] as [number, number]);
    const cellsAfter = rest.filter((p) => p.kind.startsWith("foundation")).map((p) => [p.gx, p.gy] as [number, number]);
    // Orphaned = loses its attachment trace to the foundation,
    // OR is a wall whose footing drops to red by the removal
    // (a foundation cell going can redden what stands over it).
    const orphaned = rest.filter((p) => {
      if (before.has(p.id) && !after.has(p.id)) return true;
      const footing = footingPiece(p, rest);
      if (!footing) return false;
      const wasRed = pieceStability(footing, cellsBefore).colour === "red";
      const nowRed = pieceStability(footing, cellsAfter).colour === "red";
      return !wasRed && nowRed;
    });
    if (orphaned.length) {
      const kinds = [...new Set(orphaned.map((p) => p.kind))].join(", ");
      return { ok: false as const, reason: `That ${pc.kind} holds up ${orphaned.length} piece${orphaned.length === 1 ? "" : "s"} (${kinds}) — take those down first, or they would stand unsupported, or on red.` };
    }
  }
  const refundWood = Math.floor(Number(pc.cost_wood) / 2), refundStone = Math.floor(Number(pc.cost_stone) / 2); // KEEPER half
  run("DELETE FROM snap_pieces WHERE id = ?", pieceId);
  addRes(owner, refundWood, refundStone);
  return { ok: true as const, refundWood, refundStone, purse: purse(owner) };
}

/* ── FLATTEN BRUSH (Nigel, 2026-12-26 22:24): brush an area,
   flatten to its HIGHEST or LOWEST point; Awokin are ordered
   to do the work for real over time — mining whole bricks /
   shaving fine eighths down, carrying stone in and placing
   bricks / fine skin up. Matter conserved: 1 stone per
   eighth (8 = one brick = quarry yield); fill stone is
   escrowed at order, cut stone lands in the purse as the
   work is done. Terrain law as terraform: cursed, founding
   or baked ground refuses. No instant terrain edit. */
export interface FlattenQuote {
  ok: boolean; reason?: string; mode: "highest" | "lowest";
  datumEighths: number; columns: number; workEighths: number;
  cutEighths: number; fillEighths: number; stoneNeeded: number; stoneYield: number;
}
function flattenColumns(owner: string, gx0: number, gy0: number, gx1: number, gy1: number) {
  const cols: { tileId: number; i: number; j: number; top: number; crown: number }[] = [];
  const seen = new Set<string>();
  for (let gx = Math.min(gx0, gx1); gx <= Math.max(gx0, gx1); gx++)
    for (let gy = Math.min(gy0, gy1); gy <= Math.max(gy0, gy1); gy++)
      for (const c of footprintColumns("foundation-square", gx, gy, 0)) {
        const key = `${c.i},${c.j}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const t = ownerTileOf(owner, c.i, c.j);
        if (!t) return { error: "That ground is not your land." };
        if (!isClaimed(owner, t))
          return { error: `Territory ${t.q},${t.r} stands ${claimedCount(owner, t)}/289 claimed — flattening waits on claimed ground, as terraform does.` };
        if (t.baked) return { error: "That ground is baked sealed — no flattening there." };
        cols.push({ tileId: t.id, i: c.i, j: c.j, top: columnTopEighths(owner, t, c.i, c.j), crown: crownEighths(t) });
      }
  if (!cols.length) return { error: "Brush an area first." };
  const founded = new Set<string>();
  for (const f of all("SELECT gx, gy, kind, rot FROM snap_pieces WHERE owner_key = ? AND kind LIKE 'foundation%' AND state != 'demolished'", owner))
    for (const c of footprintColumns(f.kind, f.gx, f.gy, f.rot)) founded.add(`${c.i},${c.j}`);
  if (cols.some((c) => founded.has(`${c.i},${c.j}`)))
    return { error: "A foundation stands on that ground — flatten around it, not under it." };
  if (cols.length > 2400) return { error: "That brush covers too much ground at once." };
  return { cols };
}
export function quoteFlatten(owner: string, gx0: number, gy0: number, gx1: number, gy1: number, mode: "highest" | "lowest"): FlattenQuote {
  ensureBuildTables(); settleBuild(owner);
  const empty: FlattenQuote = { ok: false, mode, datumEighths: 0, columns: 0, workEighths: 0, cutEighths: 0, fillEighths: 0, stoneNeeded: 0, stoneYield: 0 };
  const r = flattenColumns(owner, gx0, gy0, gx1, gy1);
  if ("error" in r) return { ...empty, reason: r.error };
  const tops = r.cols.map((c) => c.top);
  const datum = mode === "highest" ? Math.max(...tops) : Math.min(...tops);
  let cut = 0, fill = 0;
  for (const c of r.cols) { if (c.top > datum) cut += c.top - datum; else fill += datum - c.top; }
  return { ok: true, mode, datumEighths: datum, columns: r.cols.length,
    workEighths: cut + fill, cutEighths: cut, fillEighths: fill,
    stoneNeeded: fill, stoneYield: cut };
}
export function orderFlatten(owner: string, gx0: number, gy0: number, gx1: number, gy1: number, mode: "highest" | "lowest") {
  const q = quoteFlatten(owner, gx0, gy0, gx1, gy1, mode);
  if (!q.ok) return { ok: false as const, reason: q.reason ?? "That ground cannot be flattened." };
  if (!q.workEighths) return { ok: false as const, reason: "That ground already stands flat at that point." };
  const builder = fieldedBuilder(owner);
  if (!builder) return { ok: false as const, reason: "Field an Awokin first — flattening is their work, ordered not instant." };
  const p = purse(owner);
  if (p.stone < q.stoneNeeded)
    return { ok: false as const, reason: `Flattening up wants ${q.stoneNeeded} stone carried in — you hold ${p.stone}.`, quote: q };
  const r = flattenColumns(owner, gx0, gy0, gx1, gy1);
  if ("error" in r) return { ok: false as const, reason: r.error };
  if (q.stoneNeeded) addRes(owner, 0, -q.stoneNeeded);
  const now = Date.now();
  const duration = Math.max(4000, q.workEighths * WORK_MS_PER_COST / 4); // KEEPER pace
  const ins = run(`INSERT INTO flatten_orders (owner_key, mode, datum_eighths, columns_json, work_eighths,
    stone_escrow, builder_id, created_at, ready_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    owner, mode, q.datumEighths, JSON.stringify(r.cols), q.workEighths, q.stoneNeeded, builder, now, now + duration);
  return { ok: true as const, orderId: Number(ins.lastInsertRowid), builderId: builder, quote: q, purse: purse(owner) };
}
function applyFlattenWork(owner: string, orderId: number, budgetUnits: number): number {
  const o = one("SELECT * FROM flatten_orders WHERE id = ? AND owner_key = ? AND state = 'working'", orderId, owner);
  if (!o) return 0;
  const cols = JSON.parse(o.columns_json) as { tileId: number; i: number; j: number; top: number; crown: number }[];
  let applied = Number(o.applied_eighths);
  let budget = Math.max(0, Math.floor(budgetUnits));
  const startApplied = applied;
  let stoneDelta = 0;
  for (const c of cols) {
    if (!budget) break;
    const delta = Number(o.datum_eighths) - c.top;
    const live = one("SELECT offset_cubes AS o, surface_eighths AS e FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, c.tileId, c.i, c.j);
    const liveTop = c.crown + (live ? Number(live.o) * 8 + Number(live.e) : 0);
    const remaining = Number(o.datum_eighths) - liveTop;
    if (!remaining || Math.sign(remaining) !== Math.sign(delta)) continue;
    const step = Math.sign(remaining) * Math.min(budget, Math.abs(remaining));
    const total = (liveTop - c.crown) + step;
    const offset = Math.floor(total / 8), eighths = total - offset * 8;
    run(`INSERT INTO territory_column_state (owner_key, tile_id, col_i, col_j, offset_cubes, surface_eighths)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(owner_key, tile_id, col_i, col_j)
      DO UPDATE SET offset_cubes = excluded.offset_cubes, surface_eighths = excluded.surface_eighths`,
      owner, c.tileId, c.i, c.j, offset, eighths);
    if (step < 0) stoneDelta += -step;
    budget -= Math.abs(step);
    applied += Math.abs(step);
  }
  if (stoneDelta) addRes(owner, 0, stoneDelta);
  // Done when every column stands at datum (work_eighths was
  // the order-time measure; live ground is the truth).
  const remainingWork = cols.some((c) => {
    const live = one("SELECT offset_cubes AS o, surface_eighths AS e FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?", owner, c.tileId, c.i, c.j);
    const liveTop = c.crown + (live ? Number(live.o) * 8 + Number(live.e) : 0);
    return liveTop !== Number(o.datum_eighths) && Math.sign(Number(o.datum_eighths) - liveTop) === Math.sign(Number(o.datum_eighths) - c.top);
  });
  run("UPDATE flatten_orders SET applied_eighths = ?, state = ? WHERE id = ?",
    applied, remainingWork ? "working" : "done", o.id);
  return applied - startApplied;
}
export function flattenOrders(owner: string) {
  ensureBuildTables(); settleBuild(owner);
  return all("SELECT * FROM flatten_orders WHERE owner_key = ? ORDER BY id DESC LIMIT 20", owner).map((o) => ({
    id: o.id, mode: o.mode, datumEighths: o.datum_eighths, workEighths: o.work_eighths,
    appliedEighths: o.applied_eighths, builderId: o.builder_id, state: o.state,
  }));
}

/* ── homes ─────────────────────────────────────────────── */
/* ── EVERY HOUSE A HALL OF HEROES IN KIND (Nigel, 2026-12-27:
   "instead of having a set building for the hall of heros we can
   allow a tender to mark any of their building as the hall of
   champions it just needs room for each awokin, a hearth, an
   attunement shrine and awokin forge" + "each house is a hall
   of heroes they just have different levels of rooms and
   functionality based on the furniture and crafting tables
   inside each house").

   ONE authority: deriveHouseFunctions reckons a house's
   functions from its standing contents. The building card, the
   designation check, the benefits and the pause reasons all
   read this reckoning — no second copy anywhere.

   Containment grammar (plain): a contents piece counts for the
   house whose building it was placed in/on (standing on its
   foundation or a supported floor of it); an alchemy shrine on
   the ground within one cell of the foundation counts too.
   Adding or demolishing furniture changes function live.

   Marking = naming the Tender's CHIEF house. Lesser houses
   function fully at their furniture level unmarked; designation
   adds champion law only. Requirements lapse -> benefits PAUSE
   with the reason spoken; nothing decays, no punishment. */
export const HOUSE_FUNCTIONS: { key: string; piece: string; label: string; grants: string }[] = [
  { key: "rest", piece: "hearth", label: "Hearth", grants: "warmth and rest recovery for residents" },
  { key: "attune", piece: "attunement-shrine", label: "Attunement shrine", grants: "attune dark matter into an element" },
  { key: "forge", piece: "awokin-forge", label: "Awokin forge", grants: "forge wood and stone back into dark matter" },
  { key: "transmute", piece: "alchemy-shrine", label: "Alchemy shrine", grants: "transmute dark matter into wood or stone" },
  { key: "room", piece: "nest", label: "Nest", grants: "room for one more resident" },
  { key: "store", piece: "storage-chest", label: "Storage chest", grants: "the house store holds wood and stone" },
  { key: "mail", piece: "mailbox", label: "Mailbox", grants: "resource mail sent and claimed at this house" },
  { key: "smoke", piece: "chimney", label: "Chimney", grants: "draws hearth smoke clear of the roof" },
];
export const FORGE_COST = { wood: 8, stone: 8, dark: 10 }; // KEEPER
export const ATTUNE_COST = { dark: 4, points: 6 }; // KEEPER

export function deriveHouseFunctions(standing: Row[], house: {
  isHome: boolean; capacity: number; residentCount: number; isChief: boolean;
}) {
  const functions = HOUSE_FUNCTIONS.map((f) => ({
    ...f, count: standing.filter((p) => p.kind === f.piece).length,
    present: standing.some((p) => p.kind === f.piece),
  }));
  const has = (key: string) => functions.find((f) => f.key === key)!.present;
  const roomOk = house.isHome && house.capacity > 0 && house.residentCount <= house.capacity;
  const checklist = [
    { key: "room", label: "Room for each housed Awokin", ok: roomOk,
      detail: !house.isHome ? "not a home yet — enclose, door and roof it"
        : house.residentCount > house.capacity ? `${house.residentCount} housed, room for ${house.capacity}`
        : `room for ${house.capacity}, ${house.residentCount} housed` },
    { key: "rest", label: "A hearth", ok: has("rest"), detail: has("rest") ? "hearth standing" : "no hearth inside" },
    { key: "attune", label: "An attunement shrine", ok: has("attune"), detail: has("attune") ? "shrine standing" : "no attunement shrine inside" },
    { key: "forge", label: "An Awokin forge", ok: has("forge"), detail: has("forge") ? "forge standing" : "no Awokin forge inside" },
  ];
  const missing = checklist.filter((c) => !c.ok).map((c) => c.label.toLowerCase());
  return {
    functions, checklist, missing,
    benefitsActive: house.isChief && missing.length === 0,
  };
}

/** The Tender's chief house (marked Hall of Champions), reckoned
 *  live, or null. Champion law reads this and nothing else. */
export function chiefHall(owner: string) {
  ensureBuildTables(); settleBuild(owner);
  const b = one("SELECT * FROM snap_buildings WHERE owner_key = ? AND hall_chief = 1", owner);
  return b ? buildingView(owner, b) : null;
}
export function markHallOfChampions(owner: string, buildingId: number) {
  ensureBuildTables(); settleBuild(owner);
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  const view = buildingView(owner, b);
  if (view.hallMissing.length)
    return { ok: false as const, missing: view.hallMissing, checklist: view.hallChecklist,
      reason: `This house cannot be marked Hall of Champions yet — it still needs ${view.hallMissing.join(", ")}.` };
  const prev = one("SELECT id, name FROM snap_buildings WHERE owner_key = ? AND hall_chief = 1 AND id <> ?", owner, buildingId);
  run("UPDATE snap_buildings SET hall_chief = 0 WHERE owner_key = ?", owner);
  run("UPDATE snap_buildings SET hall_chief = 1 WHERE id = ?", buildingId);
  const name = view.name || `${view.kind} ${view.id}`;
  return { ok: true as const, movedFrom: prev ? (prev.name || `building ${prev.id}`) : null,
    message: prev
      ? `${name} is now your Hall of Champions. The mark moves from ${prev.name || `building ${prev.id}`}, which stands as an ordinary house again.`
      : `${name} is now your Hall of Champions.`,
    building: buildingView(owner, one("SELECT * FROM snap_buildings WHERE id = ?", buildingId)!) };
}
export function unmarkHallOfChampions(owner: string, buildingId: number) {
  ensureBuildTables();
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  if (!b.hall_chief) return { ok: false as const, reason: "That house does not carry the mark." };
  run("UPDATE snap_buildings SET hall_chief = 0 WHERE id = ?", buildingId);
  return { ok: true as const, message: "The mark is lifted. The house stands as an ordinary house, its furniture still working.",
    building: buildingView(owner, one("SELECT * FROM snap_buildings WHERE id = ?", buildingId)!) };
}
/** Champion law's one question: does this Awokin dwell in the
 *  chief house while its benefits stand? */
export function housedInChiefHall(owner: string, awakenedId: number): boolean {
  const chief = chiefHall(owner);
  if (!chief || !chief.hallBenefitsActive) return false;
  return chief.residents.some((r: any) => r.awakenedId === awakenedId);
}
function houseFunction(owner: string, buildingId: number, key: string) {
  const b = one("SELECT * FROM snap_buildings WHERE id = ? AND owner_key = ?", buildingId, owner);
  if (!b) return { ok: false as const, reason: "No such building of yours." };
  const view = buildingView(owner, b);
  const fn = view.functions.find((f) => f.key === key)!;
  if (!fn.present)
    return { ok: false as const, reason: `No ${fn.label.toLowerCase()} stands in that house — build one inside and the house gains that work.` };
  return { ok: true as const, view };
}
export function forgeMatter(owner: string, buildingId: number) {
  settleBuild(owner);
  const gate = houseFunction(owner, buildingId, "forge");
  if (!gate.ok) return gate;
  const p = purse(owner);
  if (p.wood < FORGE_COST.wood || p.stone < FORGE_COST.stone)
    return { ok: false as const, reason: `The forge takes ${FORGE_COST.wood} wood and ${FORGE_COST.stone} stone a working.` };
  addRes(owner, -FORGE_COST.wood, -FORGE_COST.stone);
  run("UPDATE tender_progress SET shadow_matter = shadow_matter + ? WHERE owner_key = ?", FORGE_COST.dark, owner);
  return { ok: true as const, dark: FORGE_COST.dark, purse: purse(owner) };
}
export function attuneAtShrine(owner: string, buildingId: number, element: string) {
  settleBuild(owner);
  if (!["root", "tide", "sky", "stone", "fire"].includes(element))
    return { ok: false as const, reason: "Name an element: root, tide, sky, stone or fire." };
  const gate = houseFunction(owner, buildingId, "attune");
  if (!gate.ok) return gate;
  if (purse(owner).darkMatter < ATTUNE_COST.dark)
    return { ok: false as const, reason: `The shrine takes ${ATTUNE_COST.dark} dark matter a working.` };
  run("UPDATE tender_progress SET shadow_matter = shadow_matter - ? WHERE owner_key = ?", ATTUNE_COST.dark, owner);
  run(`INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(owner_key, element) DO UPDATE SET points = points + excluded.points,
      lifetime_gains = lifetime_gains + excluded.points, updated_at = excluded.updated_at`,
    owner, element, ATTUNE_COST.points, ATTUNE_COST.points, Date.now());
  const row = one("SELECT points FROM aspect_attunement WHERE owner_key = ? AND element = ?", owner, element);
  return { ok: true as const, element, points: row?.points ?? ATTUNE_COST.points, purse: purse(owner) };
}

export function buildingView(owner: string, b: Row) {
  const pieces = all("SELECT * FROM snap_pieces WHERE building_id = ? ORDER BY id", b.id);
  const standing = pieces.filter((p) => p.state === "standing");
  const cells = new Map<string, { gx: number; gy: number }>();
  for (const p of standing) if (String(p.kind).startsWith("foundation")) cells.set(`${p.gx},${p.gy}`, { gx: p.gx, gy: p.gy });
  const cellList = [...cells.values()];
  const edgeHas = (gx: number, gy: number, rot: number) => standing.some((p) =>
    ["wall", "door", "window", "gate", "double-door", "arch-wall"].includes(p.kind) && Number(p.level) === 1 &&
    ((p.gx === gx && p.gy === gy && Number(p.rot) === rot) ||
     (p.gx === gx + [0, 1, 0, -1][rot] && p.gy === gy + [1, 0, -1, 0][rot] && Number(p.rot) === (rot + 2) % 4)));
  let enclosed = cellList.length > 0;
  for (const c of cellList) for (let rot = 0; rot < 4; rot++) {
    const n = `${c.gx + [0, 1, 0, -1][rot]},${c.gy + [1, 0, -1, 0][rot]}`;
    if (!cells.has(n) && !edgeHas(c.gx, c.gy, rot)) enclosed = false;
  }
  // A round room encloses by its 6 outer edges, not cell edges:
  // a hub cell whose foundations are round triangles is enclosed
  // when all 6 sectors stand and every outer edge carries a
  // wall/window/door at ground level.
  const roundHubs = new Map<string, Set<number>>();
  for (const p of standing) if (p.kind === "foundation-triangle-round" || String(p.kind).startsWith("foundation-eq-triangle")) {
    const k = `${p.gx},${p.gy}`;
    if (!roundHubs.has(k)) roundHubs.set(k, new Set());
    roundHubs.get(k)!.add(Number(p.rot));
  }
  let roundEnclosed = roundHubs.size > 0;
  for (const [k, sectors] of roundHubs) {
    const [gx, gy] = k.split(",").map(Number);
    if (sectors.size < 6) roundEnclosed = false;
    for (let rot = 0; rot < 6; rot++)
      if (!standing.some((p) => (isRoundVertical(String(p.kind)) || isEqVertical(String(p.kind))) && !isPost(String(p.kind))
        && Number(p.gx) === gx && Number(p.gy) === gy && Number(p.level) === 1 && Number(p.rot) === rot))
        roundEnclosed = false;
  }
  if (roundHubs.size && [...roundHubs.keys()].every((k) => cellList.some((c) => `${c.gx},${c.gy}` === k)))
    enclosed = roundEnclosed;
  const doors = standing.filter((p) => ["door", "door-triangle-round", "door-eq-triangle", "gate", "double-door"].includes(String(p.kind)));
  const roofCells = new Set(standing.filter((p) => String(p.kind).startsWith("roof") && !ROOF_TRIM.includes(String(p.kind))).map((p) => `${p.gx},${p.gy}`));
  const roundRoofed = [...roundHubs.keys()].every((k) => roofCells.has(k)
    || standing.filter((p) => (p.kind === "floor-triangle-round" || p.kind === "floor-eq-triangle") && `${p.gx},${p.gy}` === k).length >= 6);
  const roofed = cellList.length > 0 && cellList.every((c) => roofCells.has(`${c.gx},${c.gy}`) || roundHubs.has(`${c.gx},${c.gy}`)) && roundRoofed;
  const isHome = enclosed && roofed && doors.length > 0;
  const size = cellList.length;
  const kind = size <= 16 ? "house" : size <= 48 ? "fort" : "castle"; // KEEPER size bands, area-equivalent at 3-column cells
  const nests = standing.filter((p) => p.kind === "nest").length;
  // Room grammar (plain): one room per enclosed foundation cell
  // (a 6-triangle round hub is one room), plus one per upper
  // floor cell (6 triangle floors = one room). Capacity is
  // rooms + nests, and only in a true home.
  const roundRooms = [...roundHubs.values()].filter((sectors) => sectors.size === 6).length;
  const upperFloors = standing.filter((p) => p.kind === "floor" || p.kind === "floor-hatch" || p.kind === "glass-floor").length
    + Math.floor(standing.filter((p) => p.kind === "floor-triangle-round" || p.kind === "floor-eq-triangle").length / 6);
  const rooms = Math.max(0, size - roundRooms) + roundRooms + upperFloors;
  const capacity = isHome ? rooms + nests : 0; // KEEPER
  const residents = all(`SELECT r.awakened_id AS awakenedId, a.name FROM home_residents r
    JOIN awakened a ON a.id = r.awakened_id WHERE r.building_id = ?`, b.id);
  const permitted = all("SELECT awakened_id AS awakenedId FROM home_permissions WHERE building_id = ?", b.id).map((r) => r.awakenedId);
  const reckoning = deriveHouseFunctions(standing, {
    isHome, capacity, residentCount: residents.length, isChief: !!b.hall_chief,
  });
  return {
    id: b.id, name: b.name, skin: b.skin, datumEighths: b.datum_eighths,
    cells: size, kind, level: 1 + Math.floor(size / 16), enclosed, roofed,
    isHome, capacity, residents, permitted, rooms, nests,
    isChief: !!b.hall_chief, functions: reckoning.functions,
    hallChecklist: reckoning.checklist, hallMissing: reckoning.missing,
    hallBenefitsActive: reckoning.benefitsActive,
    storeWood: b.store_wood, storeStone: b.store_stone,
    upkeepPaidUntil: b.upkeep_paid_until,
    upkeepCost: { wood: Math.max(1, Math.ceil(size / 4)), stone: Math.max(1, Math.ceil(size / 4)) }, // KEEPER per period, area-equivalent
    pieces: pieces.map((p) => pieceView(p, pieces.map(asPiece))),
  };
}
function pieceView(p: Row, siblings: PieceLike[] = []) {
  const cells = siblings.filter((s) => s.kind.startsWith("foundation")).map((s) => [s.gx, s.gy] as [number, number]);
  const stab = pieceStability(asPiece(p), cells);
  const total = pieceWorkTotal(p);
  const progress = p.state === "standing" ? 1 : Math.max(0, Math.min(1, Number(p.work_done ?? 0) / total));
  return {
    id: p.id, buildingId: p.building_id, kind: p.kind, skin: p.skin,
    gx: p.gx, gy: p.gy, level: p.level, rot: p.rot, state: p.state, progress,
    costWood: p.cost_wood, costStone: p.cost_stone, fillEighths: p.fill_eighths,
    datumEighths: p.datum_eighths, footprint: JSON.parse(p.footprint || "[]"),
    territories: JSON.parse(p.territories || "[]"), builderId: p.builder_id, doorOpen: !!p.door_open,
    stability: stab.steps, stabilityColour: stab.colour, distanceTiles: stab.distanceTiles,
  };
}
export function buildState(owner: string) {
  ensureBuildTables(); settleBuild(owner);
  const buildings = all("SELECT * FROM snap_buildings WHERE owner_key = ? ORDER BY id", owner).map((b) => buildingView(owner, b));
  const loose = all("SELECT * FROM snap_pieces WHERE owner_key = ? AND building_id IS NULL ORDER BY id", owner).map((p) => pieceView(p));
  const trees = all("SELECT * FROM snap_trees WHERE owner_key = ? AND state != 'felled' ORDER BY id", owner).map((t) => ({
    id: t.id, i: t.col_i, j: t.col_j, tileId: t.tile_id,
    growth: Math.max(0, Math.min(1, (Date.now() - Number(t.planted_at)) / (Number(t.mature_at) - Number(t.planted_at)))),
    state: t.state, mature: Date.now() >= Number(t.mature_at),
  }));
  const mail = all(`SELECT m.*, t.tender_name AS senderName FROM resource_mail m
    LEFT JOIN tenders t ON ('tender:' || t.id) = m.sender_key
    WHERE m.receiver_key = ? ORDER BY m.id DESC LIMIT 50`, owner);
  const party = all(`SELECT p.awakened_id AS awakenedId, a.name FROM tender_party p JOIN awakened a ON a.id = p.awakened_id WHERE p.owner_key = ?`, owner);
  return { purse: purse(owner), skins: SKINS, costs: PIECE_COSTS, buildings, loosePieces: loose, trees, mail, party, flatten: flattenOrders(owner) };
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
  const pc = one("SELECT * FROM snap_pieces WHERE id = ? AND owner_key = ? AND kind IN ('door','door-triangle-round','door-eq-triangle','gate','double-door','portcullis','floor-hatch') AND state = 'standing'", pieceId, owner);
  if (!pc) return { ok: false as const, reason: "No standing door, gate or hatch there." };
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
  if (!view.functions.find((f) => f.key === "rest")!.present)
    return { ok: false as const, reason: "No hearth stands in that house — warmth and rest come from a hearth inside." };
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
  const gate = houseFunction(owner, buildingId, "store");
  if (!gate.ok) return gate;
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
  // Mail is a house function now: a mailbox standing in any of
  // the Tender's houses carries their resource mail.
  const hasMailbox = all("SELECT id FROM snap_buildings WHERE owner_key = ?", owner)
    .some((b) => buildingView(owner, b).functions.find((f) => f.key === "mail")!.present);
  if (!hasMailbox)
    return { ok: false as const, reason: "No mailbox stands in any of your houses — build one inside a house and its mail is yours." };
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
