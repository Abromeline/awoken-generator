// CURSED UNDERSIDE + TALLER TOPS drive (Nigel, 2026-12-16):
// "i would like to see the bottoms of the cursed lands
// mirror the top more, like the purified lands do. and
// their stalactites should be more uniform and shared. the
// more tiles that are connected together the larger the
// underground mass can be" and "a lot more variation to
// the tops of the tile map procedural generations. include
// more height differences".
//
// Proves, on emitted geometry and stored rows, never on
// construction constants:
//  - the relief field stands -4..+5 (was -2..+3), plains
//    no longer dealt flat across whole territories, and
//    the neighbour step stays inside erosion's law (<=3)
//    over whole fields, several seeds;
//  - a newly dealt tile beside a v1-dealt tile (existing
//    stored relief, never reshaped) steps lawfully except
//    a measured rarity, and columns dealt against original
//    clean ground are shore-capped at erosion's step;
//  - the cursed underside is ONE joined mass under the
//    connected region: junction columns between connected
//    tiles stand deep (no per-territory pinch), a connected
//    region centres deeper than a lone tile, and the bottom
//    mirrors the top (mountains carry points below, valleys
//    rise underneath);
//  - neighbouring prisms share full edges at tile junctions
//    (corners at 30+60k, radius S/sqrt3, measured);
//  - updateLand: a column change inside standing membership
//    re-deals nothing of the underside; a purify flip
//    re-deals whole;
//  - server: v1-stamped and player-shaped stored columns
//    untouched by generation, new relief stamped v2 within
//    amplitude with bottom mirroring top, purify reveals the
//    exact stored relief and it does not shed on the tick.
// Pictures: tops isometric, underside single-vs-connected,
// and a cross-section slice — all from emitted columns.
// Honest grading: measured emitted geometry + stored rows +
// rendered pictures; not a live seat screenshot, iPad frame
// time unproven.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import Database from "../node_modules/better-sqlite3/lib/index.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-cursed-underside-tops-"));
process.env.PORT = "39995";
process.env.MASTER_CLOCK_TICK_MS = "3600000";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const PROOF = join(process.env.HOME, "workspace/cursed-underside-tops-proof-2026-12-16");
mkdirSync(PROOF, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const ownsOffset = (di, dj) => {
  const d0 = hd(di, dj);
  for (const [dq, dr] of DIRS) {
    const dn = hd(di - 17 * dq, dj - 17 * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) return false;
  }
  return true;
};
const ownerOf = (i, j) => {
  const q0 = Math.floor(i / 17), r0 = Math.floor(j / 17);
  for (let q = q0 - 1; q <= q0 + 1; q++) for (let r = r0 - 1; r <= r0 + 1; r++)
    if (ownsOffset(i - 17 * q, j - 17 * r)) return `${q},${r}`;
  return `${q0},${r0}`;
};


const vg = await import("../client/src/voxelGen.ts");
await import("../server/dist/index.js");
await sleep(1200);
const { runMasterClockTick } = await import("../server/dist/actions.js");
const frontier = await import("../server/dist/cursedFrontier.js");

/* ── 1. THE FIELD: taller, more varied, lawful steps ────── */
{
  let mn = 99, mx = -99, maxStep = 0, pairs = 0, step2 = 0, total = 0;
  const counts = {};
  for (let s = 1; s <= 6; s++) {
    const seed = frontier.frontierSeedFor(`tender:${s}`);
    const m = new Map();
    for (let i = -170; i <= 170; i++) for (let j = -170; j <= 170; j++) {
      const v = frontier.frontierReliefAt(seed, i, j);
      m.set(`${i},${j}`, v); counts[v] = (counts[v] || 0) + 1; total++;
      mn = Math.min(mn, v); mx = Math.max(mx, v);
    }
    for (const [k, v] of m) {
      const [i, j] = k.split(",").map(Number);
      for (const [di, dj] of [[1, 0], [0, 1], [1, -1]]) {
        const n = m.get(`${i + di},${j + dj}`);
        if (n === undefined) continue;
        pairs++; const step = Math.abs(v - n);
        maxStep = Math.max(maxStep, step); if (step >= 2) step2++;
      }
    }
  }
  const pct = v => (100 * (counts[v] || 0) / total).toFixed(1) + "%";
  check("tops stand -4..+5 over whole fields (was -2..+3)",
    mn === frontier.FRONTIER_RELIEF_MIN && mx === frontier.FRONTIER_RELIEF_MAX,
    `range=${mn}..${mx} ` + [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(v => `${v}:${pct(v)}`).join(" "));
  check("plains no longer dealt flat (crown share well under v1's ~58%)",
    (counts[0] || 0) / total < 0.45, `flat=${pct(0)}`);
  check("neighbour step inside erosion law (<=3), height bought with width",
    maxStep <= 3, `maxStep=${maxStep} step>=2 ${(100 * step2 / pairs).toFixed(3)}% of ${pairs} pairs`);

  // v1 field replica, to measure the border a newly dealt
  // tile makes against standing v1 relief (never reshaped).
  const hash2 = (seed, x, y) => { let h = (seed ^ 0x9e3779b9) | 0; h = Math.imul(h ^ (x | 0), 0x85ebca6b); h = Math.imul(h ^ (y | 0), 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const vn = (seed, x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const a = hash2(seed, xi, yi), b = hash2(seed, xi + 1, yi), c = hash2(seed, xi, yi + 1), d = hash2(seed, xi + 1, yi + 1); const u = smooth(xf), v = smooth(yf); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const fbm = (seed, x, y) => 0.55 * vn(seed, x, y) + 0.30 * vn(seed ^ 0x1234, x * 2.03, y * 2.03) + 0.15 * vn(seed ^ 0x5678, x * 4.1, y * 4.1);
  const v1At = (seed, i, j) => {
    const x = i + j / 2, y = Math.sqrt(3) / 2 * j;
    const mountain = Math.max(0, (fbm(seed, x / 46, y / 46) - 0.44) / 0.56);
    const ridge = 1 - Math.abs(2 * fbm(seed ^ 0xabcd, x / 34, y / 34) - 1);
    const valley = Math.max(0, 1 - Math.abs(fbm(seed ^ 0x77aa, x / 58, y / 58) - 0.5) * 2 / 0.13);
    const plain = fbm(seed ^ 0x3333, x / 22, y / 22);
    let h = Math.pow(mountain, 1.35) * 5.4 * (0.55 + 0.45 * ridge);
    h -= valley * valley * 2.1 * (1 - mountain * 0.55);
    if (mountain < 0.08 && valley < 0.25) h += (plain - 0.5) * 0.7;
    return Math.max(-2, Math.min(3, Math.round(h)));
  };
  let borderMax = 0, borderGt3 = 0, borderPairs = 0;
  for (let s = 1; s <= 4; s++) {
    const seed = frontier.frontierSeedFor(`tender:${s}`);
    for (let i = -120; i < 120; i++) for (let j = -120; j < 120; j++) {
      const step = Math.abs(v1At(seed, i, j) - frontier.frontierReliefAt(seed, i + 1, j));
      borderPairs++; borderMax = Math.max(borderMax, step); if (step > 3) borderGt3++;
    }
  }
  check("new dealing grows from v1 mountains (border step lawful bar a rarity)",
    borderGt3 / borderPairs < 0.001,
    `v1/v2 border max=${borderMax} >3 in ${(100 * borderGt3 / borderPairs).toFixed(4)}% of pairs`);

  // Shore cap: a tile ringed by original clean ground.
  const seed = frontier.frontierSeedFor("tender:16");
  let cappedSeen = 0, uncappedMax = -99, cappedMax = -99;
  for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) {
    const shore = new Set(DIRS.map(([dq, dr]) => `${q + dq},${r + dr}`));
    const plainCols = frontier.frontierColumnsFor(seed, q, r);
    const shoreCols = frontier.frontierColumnsFor(seed, q, r, shore);
    uncappedMax = Math.max(uncappedMax, ...plainCols.map(c => c.offset), -99);
    const plainByKey = new Map(plainCols.map(c => [`${c.i},${c.j}`, c.offset]));
    for (const c of shoreCols) {
      // border columns: a neighbour owned by a shore tile.
      // (owner reckoned by nearest centre, the partition rule)
      const isBorder = DIRS.some(([di, dj]) => shore.has(ownerOf(c.i + di, c.j + dj)));
      if (isBorder) {
        cappedMax = Math.max(cappedMax, c.offset);
        if ((plainByKey.get(`${c.i},${c.j}`) ?? 0) > c.offset) cappedSeen++;
      }
    }
  }
  check("shore cap holds border columns at erosion's step against original clean ground",
    cappedMax <= frontier.FRONTIER_SHORE_CAP && cappedSeen > 0 && uncappedMax === 5,
    `borderMax=${cappedMax} cappedColumns=${cappedSeen} uncappedFieldMax=${uncappedMax}`);
}

/* ── 2. THE UNDERSIDE: one joined mass, mirroring the top ── */
const seed16 = frontier.frontierSeedFor("tender:16");
let nextId = 1;
const mkTile = (q, r, cursed, shore) => ({
  id: nextId++, q, r, cursed, spark: 0, building: null,
  element: cursed ? "stone" : "root", height: 1,
  columns: cursed ? frontier.frontierColumnsFor(seed16, q, r, shore)
    .map(c => ({ i: c.i, j: c.j, offset: c.offset, bottom: c.bottom })) : null,
  frontierRelief: cursed ? 2 : 0,
});
const shoreHeart = new Set();
for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) if (hd(q, r) <= 1) shoreHeart.add(`${q},${r}`);
const rimTiles = [];
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  const ring = hd(q, r); if (ring > 3) continue;
  rimTiles.push(mkTile(q, r, ring >= 2 ? 1 : 0, shoreHeart));
}
const rim = vg.generateLand(rimTiles);
const rimCursed = rim.tiles.filter(g => g.tile.cursed);
const rimCols = rimCursed.flatMap(g => g.columns);
const single = vg.generateLand([mkTile(0, 0, 1)]);
const flowerTiles = [];
for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) if (hd(q, r) <= 1) flowerTiles.push(mkTile(q, r, 1));
const flower = vg.generateLand(flowerTiles);
const flowerCols = flower.tiles.flatMap(g => g.columns);
const taperMax = cols => Math.max(...cols.map(c => c.taperDepth));
const bottomMin = cols => Math.min(...cols.map(c => c.bottom));
check("connected region centres deeper than a lone cursed tile",
  taperMax(flowerCols) > taperMax(single.tiles[0].columns)
  && taperMax(rimCols) > taperMax(single.tiles[0].columns),
  `single taperMax=${taperMax(single.tiles[0].columns)} bottom=${bottomMin(single.tiles[0].columns)}; `
  + `flower(7 tiles) taperMax=${taperMax(flowerCols)} bottom=${bottomMin(flowerCols)}; `
  + `rim(30 tiles) taperMax=${taperMax(rimCols)} bottom=${bottomMin(rimCols)}`);
{
  // Junction columns of the flower's centre tile: where two
  // connected territories meet, the mass must not pinch to
  // the straight edge (the old per-tile flower stood 2 deep
  // at every border).
  const centre = flower.tiles.find(g => g.tile.q === 0 && g.tile.r === 0);
  const junc = centre.columns.filter(c => DIRS.some(([di, dj]) => {
    const n = flower.columns.get(`${c.i + di},${c.j + dj}`);
    return n && n.tileId !== c.tileId;
  }));
  const jMin = Math.min(...junc.map(c => c.taperDepth));
  check("shared stalactites: no pinch at connected tile junctions",
    junc.length > 40 && jMin >= 5,
    `junctionColumns=${junc.length} taperDepth min=${jMin} max=${Math.max(...junc.map(c => c.taperDepth))} (old per-tile border=2)`);
  // Uniformity: taper depth steps at most 1 between
  // neighbouring cursed columns anywhere in the rim.
  let maxTaperStep = 0;
  for (const c of rimCols) for (const [di, dj] of [[1, 0], [0, 1], [1, -1]]) {
    const n = rim.columns.get(`${c.i + di},${c.j + dj}`);
    if (n && rimCursed.some(g => g.tile.id === n.tileId))
      maxTaperStep = Math.max(maxTaperStep, Math.abs(c.taperDepth - n.taperDepth));
  }
  check("uniform shared profile (taper step <=1 between neighbours)",
    maxTaperStep <= 1, `maxTaperStep=${maxTaperStep}`);
}
{
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const hi = rimCols.filter(c => c.offset >= 3), lo = rimCols.filter(c => c.offset <= -2);
  const hiDepth = mean(hi.map(c => -c.bottom)), loDepth = mean(lo.map(c => -c.bottom));
  // correlation of top offset with underside depth
  const mo = mean(rimCols.map(c => c.offset)), md = mean(rimCols.map(c => -c.bottom));
  let cov = 0, vo = 0, vd = 0;
  for (const c of rimCols) { cov += (c.offset - mo) * (-c.bottom - md); vo += (c.offset - mo) ** 2; vd += (-c.bottom - md) ** 2; }
  const corr = cov / Math.sqrt(vo * vd);
  check("bottom mirrors top (mountains point below, valleys rise underneath)",
    hiDepth - loDepth >= 2.5 && corr > 0.4,
    `meanDepth offset>=3: ${hiDepth.toFixed(2)} (n=${hi.length}); offset<=-2: ${loDepth.toFixed(2)} (n=${lo.length}); corr=${corr.toFixed(2)}`);
  const topMin = Math.min(...rimCols.map(c => c.top)), topMax = Math.max(...rimCols.map(c => c.top));
  let maxTopStep = 0;
  for (const c of rimCols) for (const [di, dj] of [[1, 0], [0, 1], [1, -1]]) {
    const n = rim.columns.get(`${c.i + di},${c.j + dj}`);
    if (n && rimCursed.some(g => g.tile.id === n.tileId))
      maxTopStep = Math.max(maxTopStep, Math.abs(c.top - n.top));
  }
  check("rim land tops vary across the whole amplitude, steps lawful",
    topMin === -4 && topMax >= 4 && maxTopStep <= 3,
    `rimTop=${topMin}..${topMax} maxTopStep=${maxTopStep} cursedTiles=${rimCursed.length} cols=${rimCols.length}`);
}
{
  // Shared full edges at junctions, measured on emitted
  // column centres: corners at 30+60k, radius HEX_EDGE
  // (= S/sqrt3); adjacent prisms share exactly two corners.
  const corners = c => Array.from({ length: 6 }, (_, k) => {
    const a = (30 + 60 * k) * Math.PI / 180;
    return [c.x + vg.HEX_EDGE * Math.cos(a), c.y + vg.HEX_EDGE * Math.sin(a)];
  });
  let pairs = 0, crossPairs = 0, bad = 0, maxCentreErr = 0;
  for (const c of rimCols) for (const [di, dj] of [[1, 0], [0, 1], [1, -1]]) {
    const n = rim.columns.get(`${c.i + di},${c.j + dj}`);
    if (!n) continue;
    pairs++; if (n.tileId !== c.tileId) crossPairs++;
    maxCentreErr = Math.max(maxCentreErr, Math.abs(Math.hypot(n.x - c.x, n.y - c.y) - vg.LATTICE_S));
    const shared = corners(c).filter(([x, y]) =>
      corners(n).some(([nx, ny]) => Math.hypot(nx - x, ny - y) < 1e-9)).length;
    if (shared !== 2) bad++;
  }
  check("hex law at junctions: neighbours share full edges (measured geometry)",
    bad === 0 && crossPairs > 500 && maxCentreErr < 1e-9,
    `pairs=${pairs} crossTilePairs=${crossPairs} badSharedEdges=${bad} centreSpacingErr=${maxCentreErr.toExponential(1)}`);
}
{
  // updateLand: standing membership keeps the dealing; a
  // purify flip re-deals whole.
  const before = new Map(rimCols.map(c => [`${c.i},${c.j}`, c.taperDepth]));
  const changed = rimTiles.map(t => ({ ...t }));
  const victim = changed.find(t => t.cursed);
  victim.rubbleHeight = 1;
  const upd = vg.updateLand(rim, changed, new Set([victim.id]));
  const afterCols = upd.land.tiles.filter(g => g.tile.cursed).flatMap(g => g.columns);
  const taperMoved = afterCols.filter(c => before.get(`${c.i},${c.j}`) !== c.taperDepth).length;
  check("updateLand in place: column change leaves underside dealing standing",
    !upd.wholeGenerate && taperMoved === 0,
    `wholeGenerate=${upd.wholeGenerate} regenerated=${upd.regeneratedIds.size} taperMoved=${taperMoved}`);
  const flipped = changed.map(t => t.id === victim.id ? { ...t, cursed: 0, height: 1 } : t);
  const upd2 = vg.updateLand(upd.land, flipped, new Set([victim.id]));
  check("updateLand purify flip re-deals whole (region + island membership moved)",
    upd2.wholeGenerate, `wholeGenerate=${upd2.wholeGenerate} meshDirty=${upd2.meshDirtyIds.size}`);
  // triangle census, shell rule, cursed rim near grain
  let tris = 0;
  for (const c of rimCols) {
    tris += 12;
    for (let z = c.bottom; z <= c.top; z++) for (const [di, dj] of DIRS) {
      const n = rim.columns.get(`${c.i + di},${c.j + dj}`);
      if (!n || n.top < z || n.bottom > z) tris += 2;
    }
  }
  check("cursed rim triangle census (chunked per tile, frame-sliced; iPad unproven)",
    tris > 0, `${rimCursed.length} tiles ~${tris} tris ~${Math.round(tris / rimCursed.length)}/tile`);
}

/* ── 3. SERVER: stored relief untouched, purify exact ───── */
async function call(action, args, token) {
  const r = await fetch(`${BASE}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${action} ${r.status} ${JSON.stringify(d)}`);
  return d?.data ?? d;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "drive-password-123", tenderName: "Underside Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'runewright',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='runewright',lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const ins = db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,z,curse_hp,curse_max_hp,rubble_height,frontier_relief) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?,?,?)");
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  const ring = hd(q, r); if (ring > 3) continue;
  const clean = ring <= 1;
  const id = Number(ins.run(ownerKey, q, r, clean ? "root" : "neutral", clean ? 0 : 1, now,
    0, clean ? 1 : 0, 0, clean ? null : 20, clean ? null : 20, 0, 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
// A v1-dealt cursed tile at (2,0): stamped 1, stored columns
// in the old amplitude. Generation must never reshape it.
const v1Id = tileIds.get("2,0");
db.prepare("UPDATE territory_tiles SET frontier_relief=1 WHERE id=?").run(v1Id);
const v1Cols = [];
for (let di = -8; di <= 8; di += 2) for (let dj = -8; dj <= 8; dj += 2) {
  if (hd(di, dj) > 8) continue;
  const off = Math.max(-2, Math.min(3, Math.round(2.4 * Math.sin(di * 0.4) * Math.cos(dj * 0.3))));
  if (!off) continue;
  v1Cols.push([34 + di, dj, off, Math.max(0, off)]);
}
for (const [i, j, off, bot] of v1Cols)
  db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?,?,?,?,?)")
    .run(ownerKey, v1Id, i, j, off, bot);
// A player-shaped unrelieved cursed tile at (-2,0).
const shapedId = tileIds.get("-2,0");
db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?, -34,0,2,2)")
  .run(ownerKey, shapedId);
const rowsOf = id => db.prepare("SELECT col_i AS i,col_j AS j,offset_cubes AS offset,bottom_offset AS bottom FROM territory_column_state WHERE tile_id=? ORDER BY col_i,col_j").all(id);
const v1Before = JSON.stringify(rowsOf(v1Id));

for (let t = 0; t < 4; t++) await runMasterClockTick();
check("existing v1 relief untouched (rows byte-identical, stamp still 1)",
  JSON.stringify(rowsOf(v1Id)) === v1Before
  && db.prepare("SELECT frontier_relief AS fr FROM territory_tiles WHERE id=?").get(v1Id).fr === 1,
  `v1Cols=${v1Cols.length}`);
check("player-shaped cursed tile untouched by generator",
  db.prepare("SELECT frontier_relief AS fr FROM territory_tiles WHERE id=?").get(shapedId).fr === 0
  && rowsOf(shapedId).length === 1, "");
{
  const dealt = db.prepare("SELECT id,q,r,frontier_relief AS fr FROM territory_tiles WHERE owner_key=? AND cursed=1").all(ownerKey);
  const v2 = dealt.filter(t => t.fr === 2);
  let mn = 99, mx = -99, badBottom = 0, shoreBad = 0, cols = 0;
  const cleanKeys = new Set([...tileIds.keys()].filter(k => { const [q, r] = k.split(",").map(Number); return hd(q, r) <= 1; }));
  for (const t of v2) for (const c of rowsOf(t.id)) {
    cols++; mn = Math.min(mn, c.offset); mx = Math.max(mx, c.offset);
    if (c.bottom !== Math.max(0, c.offset)) badBottom++;
    // shore: a neighbour column owned by the clean heart
    if (c.offset > frontier.FRONTIER_SHORE_CAP && DIRS.some(([di, dj]) => cleanKeys.has(ownerOf(c.i + di, c.j + dj)))) shoreBad++;
  }
  check("new relief stamped v2, amplitude -4..+5, bottom mirrors top in store",
    v2.length > 10 && mn >= -4 && mx <= 5 && badBottom === 0,
    `v2Tiles=${v2.length} storedRange=${mn}..${mx} cols=${cols} badBottom=${badBottom}`);
  check("shore cap in stored rows (no >+3 against the clean heart)",
    shoreBad === 0, `shoreViolations=${shoreBad}`);
}
// Purify the v2 tile against the heart carrying the most relief.
const edge = db.prepare(`SELECT t.id,t.q,t.r,COUNT(c.id) AS cols FROM territory_tiles t
  LEFT JOIN territory_column_state c ON c.tile_id=t.id
  WHERE t.owner_key=? AND t.cursed=1 AND t.frontier_relief=2
  AND (ABS(t.q)<=2 AND ABS(t.r)<=2 AND ABS(t.q+t.r)<=2)
  GROUP BY t.id ORDER BY cols DESC LIMIT 1`).get(ownerKey);
const colsBefore = JSON.stringify(rowsOf(edge.id));
await call("claimBonusTile", { tileId: edge.id }, token);
const edgeAfter = db.prepare("SELECT cursed FROM territory_tiles WHERE id=?").get(edge.id);
check("purify reveals exact stored relief",
  edgeAfter.cursed === 0 && JSON.stringify(rowsOf(edge.id)) === colsBefore,
  `tile=${edge.q},${edge.r} cols=${edge.cols}`);
await call("passiveLivesTick", {}, token).catch(e => console.log("passive tick note", String(e).slice(0, 160)));
check("revealed relief does not instantly shed (erosion step law)",
  JSON.stringify(rowsOf(edge.id)) === colsBefore, "");

/* ── 4. PICTURES from emitted columns ───────────────────── */
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const shade = (rgb, f) => `rgb(${rgb.map(v => Math.max(0, Math.min(255, Math.round(v * f)))).join(",")})`;
const CURSED_RAMP = ["#03211e", "#04302c", "#064a42", "#0a6b5e", "#0f8570", "#14917d", "#1da58c", "#25b39a", "#4fc4a8", "#8fe3c8"]; // -4..+5
const CLEAN_RAMP = ["#2e5d3a", "#3a7a4a", "#4c9a5e", "#6fbf7f"];
async function renderPng(name, svg) {
  writeFileSync(join(PROOF, `${name}.svg`), svg);
  try {
    const sharp = createRequire(join(process.cwd(), "package.json"))("sharp");
    await sharp(Buffer.from(svg)).png().toFile(join(PROOF, `${name}.png`));
    console.log("picture:", join(PROOF, `${name}.png`));
  } catch (e) { console.log("png note", String(e).slice(0, 160)); }
}
// (i) tops isometric with extruded sides to the underside
{
  const all = rim.tiles.flatMap(g => g.columns.map(c => ({ ...c, cursed: !!g.tile.cursed })));
  const SC = 10, lift = vg.HEX_HEIGHT * SC * 3.4;
  const proj = (c, z) => [c.x * SC - c.y * SC * 0.45, c.y * SC * 0.42 - z * lift];
  let mnX = 1e9, mxX = -1e9, mnY = 1e9, mxY = -1e9;
  for (const c of all) for (const z of [c.top, c.bottom - 1]) {
    const [x, y] = proj(c, z); mnX = Math.min(mnX, x); mxX = Math.max(mxX, x); mnY = Math.min(mnY, y); mxY = Math.max(mxY, y);
  }
  const rad = vg.HEX_EDGE * SC * 1.85;
  const corner = (cx, cy, k) => { const a = (30 + 60 * k) * Math.PI / 180; return [cx + rad * Math.cos(a), cy + rad * 0.55 * Math.sin(a)]; };
  const polys = [...all].sort((a, b) => a.y - b.y).map(c => {
    const [tx, ty] = proj(c, c.top), [bx, by] = proj(c, c.bottom - 1);
    const T = [tx - mnX + 20, ty - mnY + 20], B = [bx - mnX + 20, by - mnY + 20];
    const rgb = hexRgb(c.cursed ? CURSED_RAMP[Math.max(0, Math.min(9, c.offset + 4))] : CLEAN_RAMP[1]);
    let out = "";
    for (const k of [0, 1, 2]) { // front side faces
      const [x1, y1] = corner(T[0], T[1], k), [x2, y2] = corner(T[0], T[1], k + 1);
      const [x3, y3] = corner(B[0], B[1], k + 1), [x4, y4] = corner(B[0], B[1], k);
      out += `<polygon points="${x1},${y1} ${x2},${y2} ${x3},${y3} ${x4},${y4}" fill="${shade(rgb, 0.45 + 0.12 * k)}"/>`;
    }
    const pts = Array.from({ length: 6 }, (_, k) => corner(T[0], T[1], k).join(",")).join(" ");
    out += `<polygon points="${pts}" fill="${shade(rgb, 1)}" stroke="rgba(0,0,0,0.25)" stroke-width="0.4"/>`;
    return out;
  }).join("");
  const W = Math.ceil(mxX - mnX + 40), H = Math.ceil(mxY - mnY + 84);
  await renderPng("cursed-tops-varied-heights",
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#0b0e1a"/>${polys}`
    + `<text x="16" y="${H - 40}" fill="#e8e4d8" font-family="sans-serif" font-size="16">Cursed tops, taller dealing: -4 river floors to +5 peaks around the purified heart</text>`
    + `<text x="16" y="${H - 16}" fill="#9fb4ac" font-family="sans-serif" font-size="13">Emitted columns, sides extruded to the underside. Picture seed tender:16.</text></svg>`);
}
// (ii) underside: lone tile vs connected flower, from below
{
  const panel = (land, ox, label) => {
    const cols = land.tiles.flatMap(g => g.columns);
    const SC = 20, lift = vg.HEX_HEIGHT * SC * 3.2;
    const proj = (c, z) => [ox + c.x * SC + c.y * SC * 0.45, 400 - c.y * SC * 0.42 + z * lift];
    const rad = vg.HEX_EDGE * SC * 1.85;
    const corner = (cx, cy, k) => { const a = (30 + 60 * k) * Math.PI / 180; return [cx + rad * Math.cos(a), cy + rad * 0.55 * Math.sin(a)]; };
    const polys = [...cols].sort((a, b) => b.y - a.y).map(c => {
      const [bx, by] = proj(c, c.bottom - 1), [tx, ty] = proj(c, c.top);
      const rgb = hexRgb(CURSED_RAMP[Math.max(0, Math.min(9, c.offset + 4))]);
      let out = "";
      for (const k of [3, 4, 5]) {
        const [x1, y1] = corner(bx, by, k), [x2, y2] = corner(bx, by, (k + 1) % 6);
        const [x3, y3] = corner(tx, ty, (k + 1) % 6), [x4, y4] = corner(tx, ty, k);
        out += `<polygon points="${x1},${y1} ${x2},${y2} ${x3},${y3} ${x4},${y4}" fill="${shade(rgb, 0.4 + 0.1 * (k - 3))}"/>`;
      }
      const pts = Array.from({ length: 6 }, (_, k) => corner(bx, by, k).join(",")).join(" ");
      out += `<polygon points="${pts}" fill="${shade(rgb, 0.85)}" stroke="rgba(0,0,0,0.3)" stroke-width="0.4"/>`;
      return out;
    }).join("");
    return polys + `<text x="${ox - 150}" y="720" fill="#e8e4d8" font-family="sans-serif" font-size="16">${label}</text>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="760" viewBox="0 0 1500 760"><rect width="100%" height="100%" fill="#0b0e1a"/>`
    + panel(single, 360, `One cursed tile alone: taper ${taperMax(single.tiles[0].columns)} deep, bottom ${bottomMin(single.tiles[0].columns)}`)
    + panel(flower, 1080, `Seven connected: one joined mass, taper ${taperMax(flowerCols)} deep, bottom ${bottomMin(flowerCols)}`)
    + `<text x="16" y="40" fill="#e8e4d8" font-family="sans-serif" font-size="18">Cursed underside from below — shared stalactites, no pinch at territory junctions</text></svg>`;
  await renderPng("cursed-underside-single-vs-connected", svg);
}
// (iii) cross-section slice through heart and rim
{
  const slice = rim.tiles.flatMap(g => g.columns.map(c => ({ ...c, cursed: !!g.tile.cursed, q: g.tile.q })))
    .filter(c => c.j === 0).sort((a, b) => a.i - b.i);
  const W = 1500, H = 620, x0 = 60, y0 = 300, dx = (W - 120) / slice.length, dz = 17;
  let out = `<line x1="${x0}" y1="${y0}" x2="${W - 60}" y2="${y0}" stroke="#445" stroke-dasharray="4 4"/>`;
  let lastQ = null;
  slice.forEach((c, idx) => {
    const x = x0 + idx * dx;
    const rgb = hexRgb(c.cursed ? CURSED_RAMP[Math.max(0, Math.min(9, c.offset + 4))] : CLEAN_RAMP[1]);
    out += `<rect x="${x.toFixed(1)}" y="${(y0 - c.top * dz).toFixed(1)}" width="${(dx + 0.6).toFixed(1)}" height="${((c.top - c.bottom + 1) * dz).toFixed(1)}" fill="${shade(rgb, 0.9)}"/>`;
    if (c.q !== lastQ) {
      out += `<line x1="${x}" y1="60" x2="${x}" y2="${H - 90}" stroke="rgba(232,228,216,0.35)"/>`
        + `<text x="${x + 4}" y="52" fill="#9fb4ac" font-family="sans-serif" font-size="12">tile q=${c.q}${c.cursed ? " cursed" : " clean"}</text>`;
      lastQ = c.q;
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#0b0e1a"/>${out}`
    + `<text x="16" y="${H - 44}" fill="#e8e4d8" font-family="sans-serif" font-size="16">Cross-section (column row j=0): tops -4..+5, underside mirroring, one mass across cursed junctions</text>`
    + `<text x="16" y="${H - 18}" fill="#9fb4ac" font-family="sans-serif" font-size="13">Dashed line = crown 0. Vertical scale exaggerated vs column width. Emitted columns only.</text></svg>`;
  await renderPng("cursed-cross-section-mirror", svg);
}

writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify(results, null, 2));
const failed = results.filter(r => !r.ok);
console.log(failed.length ? `DRIVE FAILED ${failed.length}/${results.length}` : `DRIVE ${results.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
