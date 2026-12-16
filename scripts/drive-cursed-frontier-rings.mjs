// CURSED FRONTIER RINGS drive (Nigel, 2026-12-15): scratch
// land, clean heart, flat unshaped cursed rings, holes owed
// beyond, one player-shaped cursed tile and one rubble
// cursed tile the generator must never touch. Proves:
//  - a map READ mints nothing (the Mistress Mae fault),
//    however much frontier is owed, however often read;
//  - the bounded tick deals the rings in capped steps
//    (<= FRONTIER_TICK_CAP tiles a tick), grouped, until
//    every hex within FRONTIER_DEPTH of clean ground
//    stands cursed with stored relief — then idempotent;
//  - relief is one field across borders: mountains to
//    +5, river valleys to -4 (taller dealing, Nigel
//    2026-12-16; was +3/-2), adjacent columns
//    (cross-border pairs named) stepping inside
//    erosion's step of 3;
//  - shaped/rubble cursed ground untouched;
//  - purifying a frontier tile keeps its exact columns as
//    clean land and deals the next ring outward, capped;
//  - getTerritory serves cursed relief columns + stamp;
//  - no brick entities mint while cursed; the passive
//    tick's shell census accounts the purified relief.
// Renders a top-down relief picture (deep blue-green cursed, height
// shading) beside the checks. Honest grading: server +
// data proof and a rendered relief map; the 3D seat's deep blue-green
// small-hex skin is the parallel build's, not proven here.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-cursed-frontier-"));
process.env.PORT = "39996";
process.env.MASTER_CLOCK_TICK_MS = "3600000"; // the drive turns the tick by hand
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
const PROOF = join(process.env.HOME, "workspace/cursed-frontier-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };

await import("../server/dist/index.js");
await sleep(1200);
const { runMasterClockTick } = await import("../server/dist/actions.js");
const frontier = await import("../server/dist/cursedFrontier.js");
async function call(action, args, token) {
  const r = await fetch(`${BASE}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${action} ${r.status} ${JSON.stringify(d)}`);
  return d?.data ?? d;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "drive-password-123", tenderName: "Frontier Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'runewright',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='runewright',lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);

const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ins = db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,z,curse_hp,curse_max_hp,rubble_height) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?,?)");
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const rubble = (q === 0 && r === 2) ? 2 : 0;
  const id = Number(ins.run(ownerKey, q, r, clean ? "root" : "neutral", clean ? 0 : 1, now,
    clean ? 0 : 0, clean ? 1 : 0, 0, clean ? null : 20, clean ? null : 20, rubble).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
// Player-shaped cursed tile at (2,0), hard against the clean
// heart so the first tick would reach it first: a stored row.
// The generator must pass it by forever.
const shapedId = tileIds.get("2,0");
db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?,51,0,2,2)")
  .run(ownerKey, shapedId);
const rubbleId = tileIds.get("0,2");
// Far standing curse beyond the seen rim (Nigel, 2026-12-15:
// only a rim of two cursed tiles seen; the rest unlocks as
// land is purified). (6,0) stands 5 rings from the clean
// heart's edge: generation must not relieve it, the snapshot
// must not serve it, and no tick may mint toward it.
const farId = Number(ins.run(ownerKey, 6, 0, "neutral", 1, now, 0, 0, 0, 20, 20, 0).lastInsertRowid);

const counts = () => ({
  tiles: db.prepare("SELECT COUNT(*) c FROM territory_tiles WHERE owner_key=?").get(ownerKey).c,
  cursed: db.prepare("SELECT COUNT(*) c FROM territory_tiles WHERE owner_key=? AND cursed=1").get(ownerKey).c,
  relieved: db.prepare("SELECT COUNT(*) c FROM territory_tiles WHERE owner_key=? AND frontier_relief>0").get(ownerKey).c,
  colRows: db.prepare("SELECT COUNT(*) c FROM territory_column_state WHERE owner_key=?").get(ownerKey).c,
  bricks: db.prepare("SELECT COUNT(*) c FROM brick_entities WHERE owner_key=?").get(ownerKey).c,
});
const seed0 = counts();
console.log("seeded", seed0);

// 1. FIRST TICK — capped, and the shaped/rubble exemptions
// hold while their rows stand (before any read can strike
// the shaped row under the standing curse-takes-shaping law).
{
  const before = counts();
  await runMasterClockTick();
  const after = counts();
  const dealt = after.relieved - before.relieved; // every dealt tile is stamped once
  check("first tick within cap", dealt <= frontier.FRONTIER_TICK_CAP && dealt > 0,
    `dealt=${dealt} cap=${frontier.FRONTIER_TICK_CAP}`);
  const sh = db.prepare("SELECT frontier_relief AS fr FROM territory_tiles WHERE id=?").get(shapedId);
  const shCols = db.prepare("SELECT COUNT(*) c FROM territory_column_state WHERE tile_id=?").get(shapedId).c;
  check("player-shaped cursed tile untouched by generator", sh.fr === 0 && shCols === 1,
    `fr=${sh.fr} colRows=${shCols}`);
  const rb = db.prepare("SELECT frontier_relief AS fr FROM territory_tiles WHERE id=?").get(rubbleId);
  check("rubble cursed tile untouched by generator", rb.fr === 0, `fr=${rb.fr}`);
}

// 2. READS MINT NOTHING — frontier still owed, read thrice.
// (The standing read-strike may take the shaped cursed row:
// curse takes a hand's shaping, pre-existing law. Tiles,
// relief stamps and bricks must not move.)
{
  const before = counts();
  for (let i = 0; i < 3; i++) await call("getTerritory", {}, token);
  const after = counts();
  check("map reads mint nothing (tiles/stamps/bricks unchanged)",
    after.tiles === before.tiles && after.relieved === before.relieved && after.bricks === before.bricks
      && before.colRows - after.colRows <= 1,
    JSON.stringify({ before, after }));
}

// 3. BOUNDED TICKS to whole — capped steps, grouped.
let ticks = 0, maxPerTick = 0, totalMinted = 0;
while (ticks < 12) {
  const before = counts();
  const t0 = Date.now();
  await runMasterClockTick();
  const after = counts();
  const dealt = after.relieved - before.relieved;
  maxPerTick = Math.max(maxPerTick, dealt);
  totalMinted += after.tiles - before.tiles;
  ticks++;
  console.log(`tick ${ticks}: dealt=${dealt} tiles=${after.tiles} relieved=${after.relieved} colRows=${after.colRows} ${Date.now() - t0}ms`);
  if (dealt === 0) break;
}
check("every tick within cap", maxPerTick <= frontier.FRONTIER_TICK_CAP,
  `maxPerTick=${maxPerTick} cap=${frontier.FRONTIER_TICK_CAP} ticks=${ticks}`);

// Every hex within FRONTIER_DEPTH of clean ground stands;
// cursed ones relieved, except the two exemptions.
const tiles = db.prepare("SELECT id,q,r,cursed,frontier_relief AS fr FROM territory_tiles WHERE owner_key=?").all(ownerKey);
const cleanHexes = tiles.filter(t => !t.cursed);
const byHex = new Map(tiles.map(t => [`${t.q},${t.r}`, t]));
let missing = 0, unrelieved = [];
for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) {
  if (!cleanHexes.some(c => hd(q - c.q, r - c.r) <= frontier.FRONTIER_DEPTH)) continue;
  const t = byHex.get(`${q},${r}`);
  if (!t) { missing++; continue; }
  if (t.cursed && t.fr === 0 && t.id !== rubbleId) unrelieved.push(`${q},${r}`);
}
check("frontier whole: no missing hex within depth of clean", missing === 0, `missing=${missing} minted=${totalMinted}`);
check("rim is two cursed tiles (Nigel, 2026-12-15)", frontier.FRONTIER_DEPTH === 2,
  `depth=${frontier.FRONTIER_DEPTH}`);
const farRow = db.prepare("SELECT frontier_relief AS fr FROM territory_tiles WHERE id=?").get(farId);
const beyondRim = tiles.filter(t => t.cursed && t.id !== farId
  && !cleanHexes.some(c => hd(t.q - c.q, t.r - c.r) <= frontier.FRONTIER_DEPTH));
check("nothing generated beyond the rim; far curse unrelieved, untouched",
  farRow.fr === 0 && beyondRim.length === 0,
  `farFr=${farRow.fr} beyondRim=${beyondRim.map(t => `${t.q},${t.r}`).join(" ")}`);
check("standing cursed relieved in place (backfill)", unrelieved.length === 0, unrelieved.join(" "));
const rubbleRow = db.prepare("SELECT frontier_relief AS fr FROM territory_tiles WHERE id=?").get(rubbleId);
check("rubble cursed tile still untouched after all ticks", rubbleRow.fr === 0, `fr=${rubbleRow.fr}`);

// Idempotent: one more tick writes nothing.
const beforeIdle = counts();
await runMasterClockTick();
const afterIdle = counts();
check("tick idempotent at the law (zero writes)",
  JSON.stringify(beforeIdle) === JSON.stringify(afterIdle), JSON.stringify(afterIdle));

// 3. RELIEF FIELD — measured on stored columns, borders named.
const relievedTiles = tiles.filter(t => t.fr > 0);
const colMap = new Map(); // "i,j" -> {offset, tileId}
for (const row of db.prepare("SELECT tile_id AS tileId,col_i AS i,col_j AS j,offset_cubes AS offset,bottom_offset AS bottom FROM territory_column_state WHERE owner_key=?").all(ownerKey))
  colMap.set(`${row.i},${row.j}`, row);
let mn = 99, mx = -99, nonzero = 0;
const offsetCounts = {};
// Exact measure: stored rows + plains zeros over the
// relieved tiles' owned column sets.
const seed = frontier.frontierSeedFor(ownerKey);
let plains = 0, totalCols = 0, determinismBad = 0;
const field = new Map();
for (const t of relievedTiles) {
  const stored = new Map([...colMap.values()].filter(c => c.tileId === t.id).map(c => [`${c.i},${c.j}`, c.offset]));
  for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
    const i = 17 * t.q + di, j = 17 * t.r + dj;
    const d0 = hd(di, dj);
    let owned = true;
    for (const [dq, dr] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]) {
      const dn = hd(di - 17 * dq, dj - 17 * dr);
      if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owned = false; break; }
    }
    if (!owned) continue;
    totalCols++;
    const off = stored.get(`${i},${j}`) ?? 0;
    field.set(`${i},${j}`, { off, tileId: t.id });
    if (off === 0) plains++; else { nonzero++; offsetCounts[off] = (offsetCounts[off] || 0) + 1; }
    mn = Math.min(mn, off); mx = Math.max(mx, off);
    const fieldOff = frontier.frontierReliefAt(seed, i, j);
    if (fieldOff !== off && !(off === frontier.FRONTIER_SHORE_CAP && fieldOff > off)) determinismBad++;
  }
}
check("mountains stand (max offset >= +2)", mx >= 2, `max=${mx}`);
check("river valleys carve (min offset <= -3, taller dealing)", mn <= -3 && mn >= frontier.FRONTIER_RELIEF_MIN, `min=${mn}`);
check("plains roll (flat share under half, taller dealing)", plains / totalCols < 0.5,
  `plains=${plains}/${totalCols} (${(100 * plains / totalCols).toFixed(1)}%) offsets=${JSON.stringify(offsetCounts)}`);
check("stored relief is the deterministic field (shore cap aside), column for column", determinismBad === 0, `mismatches=${determinismBad}`);
let maxStep = 0, maxBorderStep = 0, borderPairs = 0;
for (const [key, c] of field) {
  const [i, j] = key.split(",").map(Number);
  for (const [di, dj] of [[1,0],[0,1],[1,-1]]) {
    const n = field.get(`${i + di},${j + dj}`);
    if (!n) continue;
    const step = Math.abs(c.off - n.off);
    maxStep = Math.max(maxStep, step);
    if (n.tileId !== c.tileId) { borderPairs++; maxBorderStep = Math.max(maxBorderStep, step); }
  }
}
check("adjacent step inside erosion law (<=3)", maxStep <= 3, `maxStep=${maxStep}`);
check("relief continuous across territory borders", borderPairs > 100 && maxBorderStep <= 3,
  `borderPairs=${borderPairs} maxBorderStep=${maxBorderStep}`);

// Elements dealt by the field: tide valleys / stone mountains
// exist in the field. (Standing cursed tiles relieved in
// place keep the element they stood with; only minted
// frontier tiles are dealt a field element — checked on the
// purify-minted ring below. The two-tile rim mints nothing
// before purify, so the field itself is scanned here.)
const fieldElements = new Set();
for (let q = -12; q <= 12; q++) for (let r = -12; r <= 12; r++)
  fieldElements.add(frontier.frontierElementAt(seed, q, r));
check("field deals elements (tide + stone present)",
  fieldElements.has("tide") && fieldElements.has("stone"),
  [...fieldElements].join(","));

// No bricks minted while cursed.
check("no brick entities minted for cursed frontier", counts().bricks === 0, `bricks=${counts().bricks}`);

// 4. SERVED DATA — getTerritory carries cursed relief columns.
const snap = await call("getTerritory", {}, token);
const servedCursed = (snap.tiles ?? []).filter(t => t.cursed && t.frontierRelief > 0);
let servedMismatch = 0, servedCols = 0;
for (const t of servedCursed) {
  const dbCols = db.prepare("SELECT COUNT(*) c FROM territory_column_state WHERE tile_id=?").get(t.id).c;
  servedCols += t.columns?.length ?? 0;
  if ((t.columns?.length ?? 0) !== dbCols) servedMismatch++;
}
check("snapshot serves cursed relief columns + stamp, matching DB",
  servedCursed.length > 0 && servedMismatch === 0 && servedCols > 1000,
  `cursedRelieved=${servedCursed.length} servedCols=${servedCols} mismatches=${servedMismatch}`);
const servedAll = snap.tiles ?? [];
const servedBeyondRim = servedAll.filter(t => t.cursed && (t.z ?? 0) === 0
  && !servedAll.some(c => !c.cursed && hd(t.q - c.q, t.r - c.r) <= frontier.FRONTIER_DEPTH));
check("snapshot sees only the two-tile rim; far curse hidden, not deleted",
  servedBeyondRim.length === 0 && !servedAll.some(t => t.id === farId)
    && !!db.prepare("SELECT 1 FROM territory_tiles WHERE id=?").get(farId),
  `servedBeyondRim=${servedBeyondRim.length} served=${servedAll.length}`);

// 5. PURIFY THE EDGE — relief persists, next ring deals.
const edge = db.prepare(`SELECT t.id,t.q,t.r,COUNT(c.id) AS cols FROM territory_tiles t
  LEFT JOIN territory_column_state c ON c.tile_id=t.id
  WHERE t.owner_key=? AND t.cursed=1 AND t.frontier_relief>0
  AND (ABS(t.q)<=2 AND ABS(t.r)<=2 AND ABS(t.q+t.r)<=2)
  GROUP BY t.id ORDER BY cols DESC LIMIT 1`).get(ownerKey);
const colsBefore = db.prepare("SELECT col_i AS i,col_j AS j,offset_cubes AS offset,bottom_offset AS bottom FROM territory_column_state WHERE tile_id=? ORDER BY col_i,col_j").all(edge.id);
const tilesBeforePurify = counts().tiles;
await call("claimBonusTile", { tileId: edge.id }, token);
const edgeAfter = db.prepare("SELECT cursed,element FROM territory_tiles WHERE id=?").get(edge.id);
const colsAfter = db.prepare("SELECT col_i AS i,col_j AS j,offset_cubes AS offset,bottom_offset AS bottom FROM territory_column_state WHERE tile_id=? ORDER BY col_i,col_j").all(edge.id);
check("purify reveals the same relief as clean land",
  edgeAfter.cursed === 0 && JSON.stringify(colsBefore) === JSON.stringify(colsAfter) && colsBefore.length > 0,
  `tile=${edge.q},${edge.r} cols=${colsBefore.length} element=${edgeAfter.element}`);
const tilesAfterPurify = counts().tiles;
const newTiles = db.prepare("SELECT q,r,cursed,frontier_relief AS fr FROM territory_tiles WHERE owner_key=?").all(ownerKey)
  .filter(t => hd(t.q - edge.q, t.r - edge.r) <= frontier.FRONTIER_DEPTH);
const stillMissing = [];
for (let dq = -frontier.FRONTIER_DEPTH; dq <= frontier.FRONTIER_DEPTH; dq++)
for (let dr = -frontier.FRONTIER_DEPTH; dr <= frontier.FRONTIER_DEPTH; dr++) {
  if (hd(dq, dr) > frontier.FRONTIER_DEPTH) continue;
  if (!byHex.has(`${edge.q + dq},${edge.r + dr}`) &&
      !db.prepare("SELECT 1 FROM territory_tiles WHERE owner_key=? AND q=? AND r=?").get(ownerKey, edge.q + dq, edge.r + dr))
    stillMissing.push(`${edge.q + dq},${edge.r + dr}`);
}
check("purify deals the next ring outward (capped event)",
  tilesAfterPurify > tilesBeforePurify && tilesAfterPurify - tilesBeforePurify <= frontier.FRONTIER_EVENT_CAP
    && stillMissing.length === 0,
  `minted=${tilesAfterPurify - tilesBeforePurify} cap=${frontier.FRONTIER_EVENT_CAP} stillMissingWithinRim=${stillMissing.length}`);
check("new ring stands relieved", newTiles.filter(t => t.cursed).every(t => t.fr > 0 || (t.q === 0 && t.r === 2)),
  `ringTiles=${newTiles.length}`);
const mintedRing = db.prepare("SELECT q,r,element FROM territory_tiles WHERE owner_key=? AND cursed=1 AND frontier_relief>0").all(ownerKey)
  .filter(t => !byHex.has(`${t.q},${t.r}`));
check("minted ring dealt its field element",
  mintedRing.length > 0 && mintedRing.every(t => t.element === frontier.frontierElementAt(seed, t.q, t.r)),
  JSON.stringify(mintedRing));
// Unlock, seen: the newly dealt rim rides the snapshot, and
// nothing beyond two rings of clean ground is served still.
const snap2 = await call("getTerritory", {}, token);
const served2 = snap2.tiles ?? [];
const served2Beyond = served2.filter(t => t.cursed && (t.z ?? 0) === 0
  && !served2.some(c => !c.cursed && hd(t.q - c.q, t.r - c.r) <= frontier.FRONTIER_DEPTH));
check("purify unlocks the next rim into sight, far curse still hidden",
  served2.length > servedAll.length && served2Beyond.length === 0
    && !served2.some(t => t.id === farId),
  `served ${servedAll.length} -> ${served2.length} beyondRim=${served2Beyond.length}`);

// 6. BRICK CENSUS — passive tick seeds the purified tile's
// shell from its relief columns (visible shell only).
await call("passiveLivesTick", {}, token).catch(e => console.log("passive tick note", String(e).slice(0, 160)));
const census = db.prepare("SELECT side, COUNT(*) c, MIN(level) mn, MAX(level) mx FROM brick_entities WHERE tile_id=? GROUP BY side").all(edge.id);
const colsAfterTick = db.prepare("SELECT col_i AS i,col_j AS j,offset_cubes AS offset,bottom_offset AS bottom FROM territory_column_state WHERE tile_id=? ORDER BY col_i,col_j").all(edge.id);
check("revealed relief does not instantly shed (erosion step law)",
  JSON.stringify(colsAfter) === JSON.stringify(colsAfterTick),
  `cols=${colsAfterTick.length}`);
check("brick census accounts purified relief (shell seeded on tick)",
  census.length > 0 && census.some(c => c.side === "top"),
  JSON.stringify(census));

// 6b. HEIGHT MAP REGISTERS IN 3D (Nigel, 2026-12-15: the
// cursed picture stood flat). The client's own generator,
// fed the served snapshot, must emit cursed small hexes at
// crown + stored relief offset — mountains up, valleys
// down — never level at the crown. Measured on the emitted
// GenColumns, and pictured below from those same columns.
{
  const voxelGen = await import("../client/src/voxelGen.ts");
  const land = voxelGen.generateLand(snap.tiles ?? []);
  const cursedTiles = land.tiles.filter(gt => gt.tile.cursed);
  const tops = cursedTiles.flatMap(gt => gt.columns.map(c => c.top - gt.crown));
  const offs = cursedTiles.flatMap(gt => gt.columns.map(c => c.offset));
  let mismatch = 0;
  for (const gt of cursedTiles) {
    const stored = new Map((gt.tile.columns ?? []).map(c => [`${c.i},${c.j}`, c.offset]));
    for (const c of gt.columns)
      if (c.offset !== (stored.get(`${c.i},${c.j}`) ?? 0) || c.top - gt.crown !== c.offset + c.rubble) mismatch++;
  }
  check("3D cursed columns stand at stored relief heights (not flat)",
    cursedTiles.length > 0 && Math.max(...tops) >= 2 && Math.min(...tops) <= -2
      && new Set(tops).size >= 4 && mismatch === 0,
    `cursedTiles=${cursedTiles.length} topRange=${Math.min(...tops)}..${Math.max(...tops)} levels=${[...new Set(tops)].sort().join(",")} mismatches=${mismatch}`);
  // Picture from the emitted columns: isometric hex tops,
  // lifted by their true top level, deep blue-green cursed / green clean.
  const all = land.tiles.flatMap(gt => gt.columns.map(c => ({ ...c, cursed: !!gt.tile.cursed })));
  const SC = 17, lift = voxelGen.HEX_HEIGHT * SC * 3.6;
  const proj = c => [c.x * SC - c.y * SC * 0.45, c.y * SC * 0.42 - c.top * lift];
  let mnX = 1e9, mxX = -1e9, mnY = 1e9, mxY = -1e9;
  for (const c of all) { const [x, y] = proj(c); mnX = Math.min(mnX, x); mxX = Math.max(mxX, x); mnY = Math.min(mnY, y); mxY = Math.max(mxY, y); }
  const rad = voxelGen.HEX_EDGE * SC * 1.9;
  const polys = [...all].sort((a, b) => (a.y - b.y) || (a.top - b.top)).map(c => {
    const [cx0, cy0] = proj(c);
    const cx = cx0 - mnX + 24, cy = cy0 - mnY + 24;
    const corners = Array.from({ length: 6 }, (_, k) => {
      const a = (30 + 60 * k) * Math.PI / 180;
      return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * 0.55 * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
    const lvl = Math.max(-2, Math.min(3, c.offset));
    const fill = c.cursed
      ? ["#021a18", "#04302c", "#064a42", "#0a6b5e", "#14917d", "#4fc4a8"][lvl + 2]
      : ["#2e5d3a", "#3a7a4a", "#4c9a5e", "#6fbf7f", "#a8e6b0", "#e8ffd8"][lvl + 2];
    return `<polygon points="${corners}" fill="${fill}" stroke="rgba(0,0,0,0.25)" stroke-width="0.4"/>`;
  }).join("");
  const W2 = Math.ceil(mxX - mnX + 48), H2 = Math.ceil(mxY - mnY + 72);
  const svg2 = `<svg xmlns="http://www.w3.org/2000/svg" width="${W2}" height="${H2}" viewBox="0 0 ${W2} ${H2}"><rect width="100%" height="100%" fill="#0b0e1a"/>${polys}<text x="16" y="${H2 - 14}" fill="#e8e4d8" font-family="sans-serif" font-size="15">Cursed frontier relief in 3D columns — dark deep blue-green small hexes lifted by stored height: mountains up, river valleys down, plains level</text></svg>`;
  writeFileSync(join(PROOF, "cursed-frontier-relief-3d.svg"), svg2);
  try {
    const { createRequire } = await import("node:module");
    const sharp = createRequire(join(process.cwd(), "package.json"))("sharp");
    await sharp(Buffer.from(svg2)).png().toFile(join(PROOF, "cursed-frontier-relief-3d.png"));
    console.log("relief picture:", join(PROOF, "cursed-frontier-relief-3d.png"));
  } catch (e) { console.log("relief png note", String(e).slice(0, 160)); }
}

// 7. PICTURE — top-down relief map, deep blue-green cursed, height shading.
const allTiles = db.prepare("SELECT id,q,r,cursed,frontier_relief AS fr FROM territory_tiles WHERE owner_key=?").all(ownerKey);
const colByTile = new Map();
for (const row of db.prepare("SELECT tile_id AS tileId,col_i AS i,col_j AS j,offset_cubes AS offset FROM territory_column_state WHERE owner_key=?").all(ownerKey)) {
  const list = colByTile.get(row.tileId) ?? new Map();
  list.set(`${row.i},${row.j}`, row.offset);
  colByTile.set(row.tileId, list);
}
const S = 7; // px per column step
const hexes = [];
let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
const pts = [];
for (const t of allTiles) {
  const stored = colByTile.get(t.id) ?? new Map();
  for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
    const d0 = hd(di, dj);
    let owned = true;
    for (const [dq, dr] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]) {
      const dn = hd(di - 17 * dq, dj - 17 * dr);
      if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owned = false; break; }
    }
    if (!owned) continue;
    const i = 17 * t.q + di, j = 17 * t.r + dj;
    const x = (i + j / 2) * S, y = (Math.sqrt(3) / 2) * j * S;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    pts.push({ x, y, off: stored.get(`${i},${j}`) ?? 0, cursed: !!t.cursed, fr: t.fr });
  }
}
const shade = (off, cursed) => {
  if (!cursed) return ["#2e5d3a", "#3a7a4a", "#4c9a5e", "#6fbf7f", "#a8e6b0", "#e8ffd8"][off + 2] ?? "#3a7a4a";
  return ["#021a18", "#04302c", "#064a42", "#0a6b5e", "#14917d", "#4fc4a8"][off + 2] ?? "#064a42";
};
for (const p of pts) {
  const cx = p.x - minX + 20, cy = p.y - minY + 20, rad = S / Math.sqrt(3);
  const corners = Array.from({ length: 6 }, (_, k) => {
    const a = (30 + 60 * k) * Math.PI / 180;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  hexes.push(`<polygon points="${corners}" fill="${shade(p.off, p.cursed)}"/>`);
}
const W = Math.ceil(maxX - minX + 40), H = Math.ceil(maxY - minY + 40);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#0b0e1a"/>${hexes.join("")}<text x="16" y="${H - 12}" fill="#e8e4d8" font-family="sans-serif" font-size="15">Cursed frontier relief — dark deep blue-green cursed small hexes, height shading -2 valley to +3 peak; green clean heart + purified edge</text></svg>`;
writeFileSync(join(PROOF, "cursed-frontier-relief.svg"), svg);
try {
  const { createRequire } = await import("node:module");
  const sharp = createRequire(join(process.cwd(), "package.json"))("sharp");
  await sharp(Buffer.from(svg)).png().toFile(join(PROOF, "cursed-frontier-relief.png"));
  console.log("picture:", join(PROOF, "cursed-frontier-relief.png"));
} catch (e) { console.log("png render note", String(e).slice(0, 160)); }

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks pass`);
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, counts: counts() }, null, 2));
process.exit(failed.length ? 1 : 0);
