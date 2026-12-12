// SMOOTH-RUNNING BUILD 3 — delta sync + payload hygiene,
// driven against the real built server (Nigel, 2026-12-11).
//
// The audit's fixture shape: a 680-tile land, 69 clean,
// 50 shaped columns on every clean tile (3,450 column
// rows, each carrying bank + placer standing server-side).
// Proves, on the wire:
//   1. GZIP: a snapshot answer rides gzipped when offered,
//      plain when not, and decodes to the same record;
//      small answers stay plain.
//   2. SLIM COLUMNS: no snapshot column carries bank or
//      placer fields; i/j/offset/bottom/ready stand, and
//      a marked column keeps its mark and order.
//   3. DELTA EQUIVALENCE: a changed-tiles-only answer,
//      merged by the client's own mergeTilesDelta onto the
//      exact base it names, equals the full snapshot tile
//      for tile in the same order — idle, after a brick
//      move + mark (column rows changed), after a tile is
//      founded (membership + order), and after a tile
//      leaves the land (removedTileIds).
//   4. FULL FALLBACK: no stamp, an unknown stamp, and a
//      stamp from another land all answer whole.
//   5. BYTES + MS: full vs delta, plain vs gzipped, and
//      the median read time of each.
//
// Run (after npm run build:server):
//   node scripts/drive-smooth-delta-sync.mjs
import { join } from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { request } from "node:http";
import { gunzipSync } from "node:zlib";
import Database from "../node_modules/better-sqlite3/lib/index.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-delta-"));
process.env.PORT = "3997";
process.env.WORKSHOP_PASSWORD = "delta-drive-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const ROOT = process.cwd();
const BASE = "http://127.0.0.1:3997";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

// The client's own merge, bundled from source — the drive
// proves the shipped merge, not a copy of it.
const scratch = mkdtempSync(join(tmpdir(), "awoken-delta-merge-"));
execFileSync(join(ROOT, "node_modules/.bin/esbuild"),
  [join(ROOT, "client/src/territoryDelta.ts"), "--bundle", "--format=esm",
   `--outfile=${join(scratch, "territoryDelta.mjs")}`], { stdio: "pipe" });
const { mergeTilesDelta } = await import(join(scratch, "territoryDelta.mjs"));

await import("../server/dist/index.js");
await sleep(2500);

/** One raw API call: wire bytes and headers exactly as served. */
function callWire(action, args, token, { gzip = false } = {}) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(args ?? {});
    const t0 = performance.now();
    const req = request(`${BASE}/api/${action}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
        ...(token ? { "x-tender-token": token } : {}),
        ...(gzip ? { "accept-encoding": "gzip" } : {}),
      },
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const wire = Buffer.concat(chunks);
        const text = res.headers["content-encoding"] === "gzip"
          ? gunzipSync(wire).toString("utf8") : wire.toString("utf8");
        let data = {};
        try { data = JSON.parse(text); } catch { /* named by checks */ }
        resolve({
          status: res.statusCode, headers: res.headers, wireBytes: wire.length,
          plainBytes: Buffer.byteLength(text), data, ms: performance.now() - t0,
        });
      });
    });
    req.on("error", reject);
    req.end(body);
  });
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

// ── seed: the audit fixture's shape ─────────────────────
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await callWire("claimTender",
  { password: process.env.WORKSHOP_PASSWORD, tenderName: "Delta Tender" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare(`INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at)
  VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?)
  ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',lighthouse_lit=1,protection_bank_ms=1800000`)
  .run(ownerKey, now);

const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const hash2 = (a, b) => { let h = 2166136261; for (const n of [a, b]) { h ^= n & 0xffff; h = Math.imul(h, 16777619); h ^= (n >> 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const spiral = [];
for (let q = -15; q <= 15; q++) for (let r = -15; r <= 15; r++)
  if (hexDist(q, r) <= 15) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
const full680 = spiral.slice(0, 680);
const cleanSet = new Set();
for (const t of full680) if (t.d <= 3) cleanSet.add(`${t.q},${t.r}`);
for (const t of full680) {
  if (cleanSet.size >= 69) break;
  if (t.d >= 4 && t.d <= 6 && hash2(t.q * 3, t.r * 7) < 0.5) cleanSet.add(`${t.q},${t.r}`);
}
const ELEMENTS = ["root", "stone", "tide", "sky"];
const tileIdByQR = new Map();
const cleanTileIds = [];
{
  const ins = db.prepare(`INSERT INTO territory_tiles
    (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,founding,mix_points,sprigs)
    VALUES (?,?,?,?,?,0,NULL,?,?,?,0,?,0)`);
  const seedAll = db.transaction(() => {
    for (const t of full680) {
      const clean = cleanSet.has(`${t.q},${t.r}`);
      const sealed = clean ? 2 : 0;
      const id = Number(ins.run(ownerKey, t.q, t.r,
        ELEMENTS[Math.floor(hash2(t.q * 13, t.r * 29) * 4) % 4],
        clean ? 0 : 1, now, sealed, clean ? sealed + 1 : 0,
        JSON.stringify({ sky: 2.5, stone: 3, tide: 1, root: 4 })).lastInsertRowid);
      tileIdByQR.set(`${t.q},${t.r}`, id);
      if (clean) cleanTileIds.push(id);
    }
    // 50 shaped columns a clean tile, bank + placer standing
    // on every row; the first column of the first tile is
    // ready (bank full), a few wear terraform marks.
    const colIns = db.prepare(`INSERT INTO territory_column_state
      (owner_key,tile_id,col_i,col_j,offset_cubes,bank_root,bank_tide,bank_sky,bank_stone,
       terraform_mark,terraform_order,bottom_offset,placer_power,placer_awakened_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const tileId of cleanTileIds) {
      for (let k = 0; k < 50; k++) {
        const ready = tileId === cleanTileIds[0] && k === 0;
        const marked = tileId === cleanTileIds[0] && k >= 1 && k <= 3;
        colIns.run(ownerKey, tileId, (k % 17) - 8, Math.floor(k / 17) - 8,
          k % 3, ready ? 10 : 2.5, ready ? 10 : 0, ready ? 10 : 10, ready ? 10 : 3,
          marked ? (k === 3 ? "mine" : "raise") : null, marked ? k : null,
          k % 3, 12.5, 42);
      }
    }
  });
  seedAll();
}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?")
  .run(tileIdByQR.get("0,0"), ownerKey);
console.log(`seeded 680 tiles (${cleanTileIds.length} clean), ${cleanTileIds.length * 50} shaped columns`);

// Settle-in read: frontier/self-heal passes land here, so
// the measured reads meet the land as it stands.
await callWire("getTerritory", {}, token);

const sameTiles = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── 1+2. full snapshot: gzip, slim columns, bytes ───────
const fullPlain = await callWire("getTerritory", {}, token);
const fullGzip = await callWire("getTerritory", {}, token, { gzip: true });
ok("full read answers whole (tilesDelta false, stamp present)",
  fullPlain.data.tilesDelta === false && typeof fullPlain.data.tilesVersion === "string"
  && fullPlain.data.tiles.length >= 680,
  `tiles=${fullPlain.data.tiles?.length} delta=${fullPlain.data.tilesDelta}`);
ok("gzip offered -> gzip served, smaller on the wire",
  fullGzip.headers["content-encoding"] === "gzip" && fullGzip.wireBytes < fullPlain.wireBytes,
  `plain=${fullPlain.wireBytes} gzip=${fullGzip.wireBytes}`);
ok("gzip decodes to the same tiles as plain",
  sameTiles(fullGzip.data.tiles, fullPlain.data.tiles));
const health = await new Promise((resolve, reject) => {
  request(`${BASE}/api/health`, { headers: { "accept-encoding": "gzip" } }, (res) => {
    const chunks = []; res.on("data", (c) => chunks.push(c));
    res.on("end", () => resolve({ headers: res.headers, bytes: Buffer.concat(chunks).length }));
  }).on("error", reject).end();
});
ok("small answer stays plain even when gzip is offered",
  health.headers["content-encoding"] === undefined, JSON.stringify(health.headers));

let shaped = 0, fat = 0, markedSeen = 0, readySeen = 0;
for (const t of fullPlain.data.tiles) for (const c of t.columns ?? []) {
  shaped++;
  if ("bank" in c || "placerPower" in c || "placerAwakenedId" in c) fat++;
  if (c.mark) { markedSeen++; if (typeof c.markOrder !== "number") fat++; }
  if (c.ready) readySeen++;
  if (typeof c.i !== "number" || typeof c.j !== "number"
    || typeof c.offset !== "number" || typeof c.bottom !== "number") fat++;
}
ok(`snapshot columns slim (${shaped} shaped, none carrying bank/placer)`,
  shaped === cleanTileIds.length * 50 && fat === 0, `shaped=${shaped} fat=${fat}`);
ok("marked columns keep mark + order; the ready column stands ready",
  markedSeen === 3 && readySeen === 1, `marked=${markedSeen} ready=${readySeen}`);
const colBytes = JSON.stringify(fullPlain.data.tiles.find((t) => t.columns?.length).columns[5]).length;
console.log(`  one unmarked shaped column on the wire: ${colBytes} bytes (was ~168)`);

// ── 3. delta equivalence, idle ──────────────────────────
async function deltaEqualsFull(base, label) {
  const d = await callWire("getTerritory", { tilesVersion: base.tilesVersion }, token);
  const merged = d.data.tilesDelta ? mergeTilesDelta(base.tiles, d.data) : null;
  const truth = await callWire("getTerritory", {}, token);
  ok(`${label}: delta merged == full snapshot, tile for tile in order`,
    d.data.tilesDelta === true && merged !== null && sameTiles(merged, truth.data.tiles),
    `changed=${d.data.tiles?.length} removed=${d.data.removedTileIds?.length} order=${!!d.data.tileOrder}`);
  return { d, truth: truth.data };
}
const idle = await deltaEqualsFull(fullPlain.data, "idle read");
ok("idle delta carries no tiles (or only truly-moved ones)",
  idle.d.data.tiles.length <= 2, `changed=${idle.d.data.tiles.length}`);

// ── 3b. a brick move + a mark: column rows change ───────
db.prepare(`UPDATE territory_column_state SET offset_cubes=offset_cubes+1, bottom_offset=bottom_offset+1
  WHERE owner_key=? AND tile_id=? AND col_i=0 AND col_j=-8`).run(ownerKey, cleanTileIds[1]);
db.prepare(`UPDATE territory_column_state SET terraform_mark='mine', terraform_order=7
  WHERE owner_key=? AND tile_id=? AND col_i=1 AND col_j=-8`).run(ownerKey, cleanTileIds[1]);
const brick = await deltaEqualsFull(idle.truth, "brick move + mark");
ok("brick delta names the one moved tile",
  brick.d.data.tiles.length === 1 && brick.d.data.tiles[0].id === cleanTileIds[1],
  `changed=${brick.d.data.tiles.map((t) => t.id)}`);

// ── 3c. a tile founded: membership + order move ─────────
const foundedId = Number(db.prepare(`INSERT INTO territory_tiles
  (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,founding,mix_points,sprigs)
  VALUES (?,16,0,'neutral',0,0,NULL,?,0,1,1,?,0)`)
  .run(ownerKey, Date.now(), JSON.stringify({ sky: 0, stone: 0, tide: 0, root: 0 })).lastInsertRowid);
const founded = await deltaEqualsFull(brick.truth, "tile founded");
ok("founding delta carries the new tile and the order",
  founded.d.data.tiles.some((t) => t.id === foundedId) && Array.isArray(founded.d.data.tileOrder));

// ── 3d. a tile leaves the land ──────────────────────────
const departedId = tileIdByQR.get("15,0") ?? foundedId;
db.prepare("DELETE FROM territory_tiles WHERE id=?").run(departedId);
const departed = await deltaEqualsFull(founded.truth, "tile departed");
ok("departure delta names the removed tile",
  departed.d.data.removedTileIds.includes(departedId),
  `removed=${departed.d.data.removedTileIds}`);

// ── 4. full fallback ────────────────────────────────────
const unknown = await callWire("getTerritory", { tilesVersion: "no-such-stamp" }, token);
ok("unknown stamp answers whole, never an error",
  unknown.status === 200 && unknown.data.tilesDelta === false
  && unknown.data.tiles.length === departed.truth.tiles.length);
const claim2 = (await callWire("claimTender",
  { password: process.env.WORKSHOP_PASSWORD, tenderName: "Other Tender" })).data;
const foreign = await callWire("getTerritory",
  { tilesVersion: departed.truth.tilesVersion }, claim2.token);
ok("another land's stamp answers whole on this land",
  foreign.data.tilesDelta === false);

// ── 5. bytes + ms ───────────────────────────────────────
const fullMs = [], deltaMs = [];
let base = (await callWire("getTerritory", {}, token)).data;
for (let i = 0; i < 5; i++) {
  const f = await callWire("getTerritory", {}, token);
  fullMs.push(f.ms); base = f.data;
  const d = await callWire("getTerritory", { tilesVersion: base.tilesVersion }, token);
  deltaMs.push(d.ms); base = { ...base, tilesVersion: d.data.tilesVersion };
}
const deltaGzip = await callWire("getTerritory", { tilesVersion: base.tilesVersion }, token, { gzip: true });
const tilesJsonBytes = Buffer.byteLength(JSON.stringify(fullPlain.data.tiles));
const restBytes = fullPlain.plainBytes - tilesJsonBytes;
console.log(`\n  MEASURED (680 tiles, ${cleanTileIds.length} clean, 50 shaped/clean):`);
console.log(`  full snapshot plain   ${fullPlain.plainBytes} B  (tiles ${tilesJsonBytes} B, every other slice ${restBytes} B)`);
console.log(`  full snapshot gzip    ${fullGzip.wireBytes} B wire`);
console.log(`  idle delta plain      ${idle.d.plainBytes} B  (${idle.d.data.tiles.length} changed tiles)`);
console.log(`  idle delta gzip       ${deltaGzip.wireBytes} B wire`);
console.log(`  brick-move delta      ${brick.d.plainBytes} B plain`);
console.log(`  median read ms        full ${median(fullMs).toFixed(1)}  delta ${median(deltaMs).toFixed(1)} (server settle included in both)`);
ok("idle delta is a fraction of the full snapshot",
  idle.d.plainBytes < fullPlain.plainBytes / 10,
  `delta=${idle.d.plainBytes} full=${fullPlain.plainBytes}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
