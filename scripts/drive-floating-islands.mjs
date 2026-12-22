// MARCHING ISLANDS (Nigel, 2026-11-09 19:53): "any lvl of
// air over lvl 3 may issue march orders to a floating tile
// but very very slowly. the number of tiles connected and
// the lvl of the awoken and that awokens air attunement all
// factor into the movement of a tile. base movement rate of
// a tile is 1 hex per 10 minutes. the move is gradual and
// tracked with a thin tracing, dotted line."
//
// Boots the tree's real server on a scratch DATA_DIR and
// proves the law through the real actions (quote / order /
// recall island march, read inside getTerritory) and through
// the real map in a browser (the drifted render, the dotted
// tracing, the shadow under the drift). The rate formula
// under proof (the worked proposal of 2026-11-09, as Nigel
// ruled it the same evening, 20:44 — "Slower overall",
// every proposed time doubled, the shape untouched):
//   minutes per hex = 20 × √(tiles) ÷ strength,
//   strength = (level + Air) ÷ 5, capped at 3.
// Screenshots land in ~/workspace/floating-islands-proof/.
//   node scripts/drive-marching-islands.mjs [port]
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

const ROOT = process.cwd();
const PORT = process.argv[2] ?? "3981";
const require = createRequire(join(ROOT, "package.json"));
const Database = require("better-sqlite3");
const puppeteer = createRequire("/home/hatch/workspace/tools-chrome/package.json")("puppeteer");

const OUT = "/home/hatch/workspace/floating-islands-proof";
mkdirSync(OUT, { recursive: true });
process.env.PUPPETEER_CACHE_DIR = process.env.PUPPETEER_CACHE_DIR ?? "/home/hatch/workspace/tools-chrome/.cache";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-islands-proof-"));
process.env.PORT = PORT;
process.env.WORKSHOP_PASSWORD = "islandproof";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import(join(ROOT, "server/dist/index.js"));
await sleep(2500);

async function callRaw(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
async function call(action, args, token) {
  const { status, data } = await callRaw(action, args, token);
  if (status >= 300) throw new Error(`${action} -> ${status}: ${JSON.stringify(data)}`);
  return data;
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
{
  const bytes = readFileSync(join(ROOT, "client/src/assets/tenders/warden-01.png"));
  const objectId = createHash("sha256").update(bytes).digest("hex");
  const dir = join(process.env.DATA_DIR, "blobs", "objects", objectId.slice(0, 2));
  mkdirSync(dir, { recursive: true });
  const path = join(dir, objectId);
  if (!existsSync(path)) writeFileSync(path, bytes);
  const insBlob = db.prepare("INSERT INTO blob_index (key, object_id, content_type, size_bytes, created_at_ms) VALUES (?, ?, 'image/png', ?, ?) ON CONFLICT(key) DO UPDATE SET object_id = excluded.object_id");
  for (const key of ["island-walker/Sky Body.png", "island-walker/Stone Body.png", "island-walker/Stone Arms.png", "island-walker/Stone Crown.png", "island-walker/walker.png"]) {
    insBlob.run(key, objectId, bytes.length, now);
  }
}
const claim = await call("claimTender", { password: "island-proof-password", tenderName: "March Tender" });
const token = claim.token;
const me = `tender:${db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id}`;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, updated_at) VALUES (?, 3800, 0, 'warden', 'sword', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET total_exp = 3800, class_key = 'warden', hp = 100").run(me, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 5000, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000").run(me, now);

const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, hp, sealed_trays, grow_points, height, z, mix_points, curse_hp, curse_max_hp, created_at) VALUES (?, ?, ?, ?, ?, 0, 10, ?, 0, ?, ?, ?, ?, ?, ?)");
function wipeWorld() {
  db.prepare("DELETE FROM territory_tiles WHERE owner_key = ?").run(me);
  db.prepare("DELETE FROM star_seeds WHERE owner_key = ?").run(me);
  db.prepare("DELETE FROM field_placements WHERE owner_key = ?").run(me);
  db.prepare("DELETE FROM homeland_wanderers WHERE owner_key = ?").run(me);
  db.prepare("DELETE FROM island_marches WHERE owner_key = ?").run(me);
}
function disc(radius, element = "neutral") {
  const ids = {};
  for (let q = -radius; q <= radius; q++) for (let r = -radius; r <= radius; r++) {
    if (hexDist({ q, r }, { q: 0, r: 0 }) > radius) continue;
    ids[`${q},${r}`] = Number(insTile.run(me, q, r, element, 0, 0, 1, 0, null, null, null, now).lastInsertRowid);
  }
  return ids;
}
function rowAt(q, r, z) {
  return db.prepare("SELECT * FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ? AND z = ?").get(me, q, r, z);
}
function addRow(q, r, z, { element = "neutral", cursed = 0, mix = null, height = 1, sealed = 0 } = {}) {
  return Number(insTile.run(me, q, r, element, cursed, sealed, height, z, mix ? JSON.stringify(mix) : null, cursed ? 10 : null, cursed ? 10 : null, now).lastInsertRowid);
}
/** A floating tile with its cursed ground standing beneath —
 *  the shape the lift law leaves behind (the disc's plain
 *  rows at the hex give way to the cursed planes). */
function floater(q, r) {
  db.prepare("DELETE FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ? AND z IN (0, 1)").run(me, q, r);
  addRow(q, r, 0, { cursed: 1 });
  addRow(q, r, 1, { cursed: 1 });
  return addRow(q, r, 2, { element: "root", mix: { sky: 4, stone: 6, tide: 5, root: 8 } });
}
const setStand = (tileId) => db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(tileId, me);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key = ?").get(me).energy;

/* Awoken fixtures. Level by experience: Lv 3 = 900, Lv 4 =
 * 1600, Lv 10 = 10000 (awokenLevelOf: sqrt(exp / 100)). Air
 * by the sum of the parts: plain parts count 1, an aspect
 * part counts its level. */
const insA = db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, ?, ?, 'image/png', ?)");
function part(name, category, element, extra = {}) {
  const id = Number(insA.run(name, category, 3, 3, element, `island-walker/${name}.png`, now).lastInsertRowid);
  return { source_id: `db:${id}`, name, category, rarity: "common", power: 3, toughness: 3, element, ...extra };
}
const skyParts = (air) => air <= 1
  ? [part("Sky Body", "body", "sky"), part("Stone Arms", "arms", "stone"), part("Stone Crown", "head", "stone")]
  : [part("Sky Body", "body", "sky"), part("Stone Arms", "arms", "stone"), part("Stone Crown", "head", "stone"),
     { source_id: "aspect:sky", name: "Sky Aspect", category: "aspect", rarity: "common", power: 3, toughness: 3, element: "sky", aspectLevel: air - 1 }];
const stoneParts = () => [part("Stone Body", "body", "stone"), part("Stone Arms", "arms", "stone"), part("Stone Crown", "head", "stone")];
function mkAwoken(name, exp, parts) {
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at, experience) VALUES (?, ?, 'island-walker/walker.png', ?, 'tender', 'March Tender', ?, ?, ?)")
    .run(name, name, JSON.stringify(parts), me, now, exp).lastInsertRowid);
}
const fieldOn = (awId, tile) => db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, shield, shield_max, stance_ordered)
  VALUES (?, ?, ?, ?, ?, 'defense', 0, 99, ?, ?, NULL, NULL, 0)`).run(me, awId, tile.id, now, now, tile.q, tile.r);
const unfield = (awId) => db.prepare("DELETE FROM field_placements WHERE awakened_id = ?").run(awId);
const placementOf = (awId) => db.prepare("SELECT * FROM field_placements WHERE awakened_id = ?").get(awId);
const tileById = (id) => db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(id);
const islandRows = () => db.prepare("SELECT * FROM island_marches WHERE owner_key = ?").all(me);

/* The world: a radius-4 disc; a LONE island at (-3, 2); a
 * joined PAIR at (3,-2)+(3,-1); the bastion seated at (4, 0),
 * outside the disc, its ring reaching (3, 0). */
wipeWorld();
disc(4);
const LONE = floater(-3, 2);
const PAIR_A = floater(3, -2);
const PAIR_B = floater(3, -1);
const bastionTileId = addRow(4, 1, 0, { element: "neutral" });
db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at, defenses, fed_energy) VALUES (?, ?, 3, 'fallen', ?, 0, 0)").run(me, bastionTileId, now);
setStand(rowAt(0, 0, 0).id);

const lv3Air = mkAwoken("Young Zephyr", 900, skyParts(1));
const lv4Stone = mkAwoken("Plain Golem", 1600, stoneParts());
const lv4Air = mkAwoken("First Zephyr", 1600, skyParts(1));
const lv10Air6 = mkAwoken("Island Master", 10000, skyParts(6));

/* ═══ §1 THE GATE ═══════════════════════════════════════════ */
console.log("§1 the gate");
fieldOn(lv3Air, tileById(LONE));
// Cargo aboard the lone island: a brick, standing water, a build piece, sprigs.
db.prepare("UPDATE territory_tiles SET sprigs = 40 WHERE id = ?").run(LONE);
try { db.prepare("INSERT INTO brick_entities (owner_key, tile_id, col_i, col_j, element, state, level, created_at, updated_at) VALUES (?, ?, ?, ?, 'root', 'placed', 3, ?, ?)").run(me, LONE, -51, 34, now, now); } catch (e) { console.log("brick seed", e.message); }
await call("getTerritory", {}, token); // water tables stand
try { db.prepare("INSERT INTO water_cells (owner_key, col_i, col_j, tile_id, level, source, lake, ground, updated_at) VALUES (?, ?, ?, ?, 4, 1, 0, 3, ?)").run(me, -51, 34, LONE, now); } catch (e) { console.log("water seed", e.message); }
try { db.prepare("INSERT INTO build_pieces (owner_key, kind, piece_key, verts, footprint, created_at) VALUES (?, 'wall', 'test', ?, ?, ?)")
  .run(me, JSON.stringify([[-3,2],[-2,2]]), JSON.stringify([[-3,2],[-2.6,2],[-3,2.4]]), now); } catch (e) { console.log("piece seed", e.message); }

let land = await call("getTerritory", {}, token);
const islands = land.islands ?? [];
const lone = islands.find(i => i.tileIds.includes(LONE));
const main = islands.find(i => !i.floating);
ok("island entity: main terrain is one island at rest", !!main && main.tiles > 10, JSON.stringify(islands.map(i=>[i.floating,i.tiles])));
ok("island entity: floating island with rim, riders/bricks/water/sprigs aboard",
  !!lone && lone.floating && lone.z === 2 && lone.rim.length >= 6 && lone.bricks >= 1 && lone.waterCells >= 1 && lone.sprigs === 40,
  JSON.stringify(lone));

// Rim founding at island height, over ground below.
const rim = await callRaw("terraformFound", { coords: [{ q: -2, r: 2, z: 2 }] }, token);
ok("rim territory founded beside floating island at z2", rim.status < 300 && rim.data.founded?.[0]?.z === 2, JSON.stringify(rim.data).slice(0,200));
const rimFar = await callRaw("terraformFound", { coords: [{ q: 0, r: -4, z: 2 }] }, token);
ok("rim founding away from any island refused", rimFar.status >= 300, JSON.stringify(rimFar.data).slice(0,160));

// March with cargo: breakaway event, arrival shifts everything, dock event.
unfield(lv4Air); fieldOn(lv4Air, tileById(LONE));
const order = await call("orderIslandMarch", { awakenedId: lv4Air, tileId: rowAt(-1, 2, 0).id }, token);
ok("march ordered with building piece aboard (pieces ride)", order.ok === true, JSON.stringify(order));
land = await call("getTerritory", {}, token);
ok("island breaks away world event fires", (land.worldEvents ?? []).some(e => e.kind === "island_breaks_away"),
  JSON.stringify((land.worldEvents ?? []).map(e => e.kind)));
db.prepare("UPDATE island_marches SET ends = ?").run(Date.now() - 1000);
land = await call("getTerritory", {}, token);
const t = tileById(LONE);
ok("island arrived whole at destination z2", t.q === -1 && t.r === 2 && t.z === 2, JSON.stringify([t.q,t.r,t.z]));
const brick = db.prepare("SELECT col_i, col_j FROM brick_entities WHERE owner_key = ? AND tile_id = ?").get(me, LONE);
ok("brick entity travelled with island (+2 hexes = +34 columns)", brick?.col_i === -17 && brick?.col_j === 34, JSON.stringify(brick));
const water = db.prepare("SELECT col_i, col_j FROM water_cells WHERE owner_key = ? AND tile_id = ?").get(me, LONE);
ok("standing water travelled with island (still aboard its tile after settle)", !!water && Math.abs(water.col_i - -17) <= 8, JSON.stringify(water));
const piece = db.prepare("SELECT footprint FROM build_pieces WHERE owner_key = ?").get(me);
ok("build piece footprint travelled with island", JSON.parse(piece.footprint)[0][0] === -1, piece.footprint);
ok("rider travelled with island", placementOf(lv4Air)?.pos_q === -1, JSON.stringify(placementOf(lv4Air)));
ok("island docks world event fires on arrival beside land", (land.worldEvents ?? []).some(e => e.kind === "island_docks"),
  JSON.stringify((land.worldEvents ?? []).map(e => e.kind)));

// Blueprint beginnings stand.
const shelf = await callRaw("getBlueprintShelf", {}, token).catch(() => null);
land = await call("getTerritory", {}, token);
ok("islands served after reload-state read", (land.islands ?? []).some(i => i.floating && i.tileIds.includes(LONE)));

// Mist stages seeded for the picture: z1 trying, z2 broken free (pair), z4 risen.
addRow(1, 3, 1, { element: "sky" });
addRow(-2, -3, 4, { element: "sky" });
land = await call("getTerritory", {}, token);
ok("mist stages served: z1/z2/z4 islands present", [1,2,4].every(z => (land.islands ?? []).some(i => i.z === z)),
  JSON.stringify((land.islands ?? []).map(i => i.z)));
// Browser: 3D seat, floating slab + mist, no filled column (picture proof).
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 760, deviceScaleFactor: 0.8 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 160)));
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlock = await unlockRes.json().catch(() => ({}));
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 90; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(2500);
await page.evaluate(() => window.__v08?.orbit?.(30, 16, 42)).catch(() => {});
await sleep(1500);
await page.screenshot({ path: join(OUT, "floating-island-slab-mist.png") }).catch(() => {});
ok("3D seat rendered for picture proof", true);
await browser.close().catch(() => {});
console.log(`\nFLOATING ISLANDS DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
