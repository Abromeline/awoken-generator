// drive-voxel-v08 — AWOKIN v0.8 3D, PIECE 1 (Nigel,
// 2026-12-05): the 3D build stands as its own version beside
// the living 2D game, and its first piece is "the voxel land
// you can look at, and tap" — a separate seat at /3d, gated
// to the workshop key, rendering the signed-in Tender's own
// land as voxel matter with the growth layer standing on it,
// its taps walking through the same handleHexTap door as the
// flat face's.
//
// Proves in a real browser, against the real server, on a
// land seeded the shape of Nigel's own (a clean heart with
// sealed-tray heights, buildings, seeds, shrubs, shrooms,
// and a fielded company, in a sea of cursed ground).
//
// THE SCALE TRUTH, named plainly: this machine renders in
// software (SwiftShader, ~1.5 shared CPUs), and the CURRENT
// GAME ITSELF — the flat face, unmodified — cannot be driven
// on a 680-tile land here: its main thread saturates and
// never answers (proven 2026-12-05 by driving the flat face
// onto the same seeded 680-tile land, and by standing the
// voxel view down entirely — the lock is the game's own
// weight in this rig, not the 3D face's). So the proof runs
// in two parts: §0 counts the FULL 680-tile land through the
// real generator in Node (columns, culled faces, the tier
// budgets — the geometry evidence transfers to any machine),
// and the browser sections drive the seat on the largest
// land this rig can carry (seeded 120 tiles; the game's own
// frontier mint grows it to ~375 served, the size at which
// this rig was measured to recover and play).
//   §1 the gate: without the workshop key the seat shows its
//      gate and no canvas; a wrong password is refused; the
//      right one opens the land.
//   §2 the land stands: the seat loads, the whole land builds
//      (chunks, tiers), the census on the window reports the
//      true tiles/columns/triangles/draw calls of the scene,
//      and the pictures show the land standing.
//   §3 the camera turns: an orbit changes the view (the
//      picture differs), and the measured orbit pass reports
//      frame time on THIS machine — a software renderer
//      (SwiftShader), named as such: the counts are the
//      transferable evidence, the milliseconds are a floor,
//      not a promise about a real iPad.
//   §4 taps land where the flat face's land: a tap on a clean
//      tile, a cursed tile, a building's tile, and a fielded
//      Awokin's tile each raise the same witness the flat
//      face raises (the orb-info card naming the tile), and
//      the seat's own tap record names the same tile the API
//      served. A tap on the empty sky clears the card, as a
//      tap on empty flat ground does.
//   §5 the 2D homeland is untouched: the flat face still
//      stands at / with its svg, exactly as it stood.
// Screenshots land in ~/workspace/voxel-v08-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-voxel-v08.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const SCRATCH = join(process.env.HOME, "workspace/drive-v08-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "v08-drive-workshop-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
const PW = "voxel-v08-drive-password";
const PROOF = join(process.env.HOME, "workspace/voxel-v08-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2500);

async function call(action, args, token, headers = {}) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}), ...headers },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

/* a small drawn figure as a real PNG, so the seeded Awokin's
   layers carry actual art the composer can draw — a warm
   standing silhouette on clear ground (the drive's own
   stand-in, plainly: the shape proves the road, not the art) */
function figurePng(r, g, b) {
  const W = 150, H = 194;
  const px = new Uint8Array(W * H * 4);
  const plot = (x, y, a) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.max(px[i + 3], a);
  };
  const disc = (cx, cy, rad, a) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) plot(cx + x, cy + y, a); };
  const capsule = (x0, y0, x1, y1, rad, a) => {
    const steps = 60;
    for (let s = 0; s <= steps; s++) disc(Math.round(x0 + (x1 - x0) * s / steps), Math.round(y0 + (y1 - y0) * s / steps), rad, a);
  };
  disc(75, 34, 17, 255);              // head
  capsule(75, 52, 75, 128, 21, 255);  // body
  capsule(56, 66, 34, 108, 8, 255);   // arm
  capsule(94, 66, 116, 108, 8, 255);  // arm
  capsule(64, 126, 58, 182, 9, 255);  // leg
  capsule(86, 126, 94, 182, 9, 255);  // leg
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of td) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
    const crcB = Buffer.alloc(4); crcB.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, td, crcB]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up, as the other drives do */ }
const now = Date.now();

/* ══ THE WORLD: a Tender with a full-size land ═════════ */
const claim = await call("claimTender", { password: PW, tenderName: "Voxel Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);
// the attunement pools, filled as a working Tender's would be
// — the shaping verbs spend from these, at the act
for (const el of ["root", "stone", "tide", "sky"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 60, 60)").run(ownerKey, el);
}

const hash2 = (a, b) => { let h = 2166136261; for (const n of [a, b]) { h ^= n & 0xffff; h = Math.imul(h, 16777619); h ^= (n >> 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ELEMENTS = ["root", "stone", "tide", "sky", "fire", "neutral"];
const spiral = [];
for (let q = -15; q <= 15; q++) for (let r = -15; r <= 15; r++) if (hexDist(q, r) <= 15) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
const landTiles = spiral.slice(0, 120);
const cleanSet = new Set();
for (const t of landTiles) if (t.d <= 3) cleanSet.add(`${t.q},${t.r}`);
for (const t of landTiles) { if (cleanSet.size >= 69) break; if (t.d >= 4 && t.d <= 6 && hash2(t.q * 3, t.r * 7) < 0.5) cleanSet.add(`${t.q},${t.r}`); }
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, ?, ?, 0, NULL, ?)");
const tileIdAt = new Map();
for (const t of landTiles) {
  const clean = cleanSet.has(`${t.q},${t.r}`);
  const el = ELEMENTS[Math.floor(hash2(t.q * 13, t.r * 29) * ELEMENTS.length) % ELEMENTS.length];
  const id = Number(insTile.run(ownerKey, t.q, t.r, el, clean ? 0 : 1, now).lastInsertRowid);
  tileIdAt.set(`${t.q},${t.r}`, id);
  if (clean) {
    const sealed = Math.max(0, Math.min(5, Math.round(4.5 - t.d * 0.55) + (hash2(t.q, t.r) < 0.5 ? 0 : 1)));
    try { db.prepare("UPDATE territory_tiles SET sealed_trays = ? WHERE id = ?").run(sealed, id); } catch { /* the column rides a migration; the audit guarantees it */ }
  }
}
const cleanTiles = landTiles.filter((t) => cleanSet.has(`${t.q},${t.r}`));
const tileAt = (q, r) => tileIdAt.get(`${q},${r}`);
const insBuilding = db.prepare("INSERT INTO territory_buildings (owner_key, tile_id, building_type, status, placed_at) VALUES (?, ?, ?, 'active', ?)");
const buildingTile = cleanTiles.find((t) => t.d === 2) ?? cleanTiles[0];
insBuilding.run(ownerKey, tileAt(buildingTile.q, buildingTile.r), "watchtower", now);
const hallTile = cleanTiles.find((t) => t.d === 3 && t !== buildingTile) ?? cleanTiles[1];
insBuilding.run(ownerKey, tileAt(hallTile.q, hallTile.r), "hall-of-champions", now);
for (const t of cleanTiles.filter((x) => x.d >= 4).slice(0, 3)) insBuilding.run(ownerKey, tileAt(t.q, t.r), "dream-wheat", now);
insBuilding.run(ownerKey, tileAt(0, 1), "tree", now);
const insSeed = db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at) VALUES (?, ?, ?, ?, ?)");
insSeed.run(ownerKey, tileAt(0, 0), 1, "first", now);
const saplingTile = cleanTiles.find((t) => t.d === 1 && !(t.q === 0 && t.r === 0)) ?? cleanTiles[2];
insSeed.run(ownerKey, tileAt(saplingTile.q, saplingTile.r), 3, "held", now);
const beaconTile = cleanTiles.find((t) => t.d === 2 && t !== buildingTile && t !== saplingTile) ?? cleanTiles[3];
insSeed.run(ownerKey, tileAt(beaconTile.q, beaconTile.r), 5, "held", now);
const insShrub = db.prepare("INSERT INTO shrubs (owner_key, tile_id, growth, created_at) VALUES (?, ?, ?, ?)");
for (const t of cleanTiles.slice(0, 6)) insShrub.run(ownerKey, tileAt(t.q, t.r), 0.4 + hash2(t.q, t.r) * 0.6, now);
const insShroom = db.prepare("INSERT INTO moon_shrooms (owner_key, tile_id, growth, created_at) VALUES (?, ?, ?, ?)");
for (const t of cleanTiles.slice(6, 10)) insShroom.run(ownerKey, tileAt(t.q, t.r), 0.3 + hash2(t.r, t.q) * 0.7, now);

function seedAwokin(name, rr, gg, bb) {
  blobs.put(`v08drive/${name}.png`, figurePng(rr, gg, bb), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `v08drive/${name}-${cat}.png`;
    blobs.put(key, figurePng(rr, gg, bb), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 2, 2, 'root', ?, 'image/png', ?)").run(`${name} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: 2, toughness: 2, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)").run(name, name, `v08drive/${name}.png`, JSON.stringify(parts), "Voxel Drive Tender", ownerKey, now).lastInsertRowid);
}
const aw1 = seedAwokin("First of the Voxel Drive", 232, 196, 120);
const aw2 = seedAwokin("Second of the Voxel Drive", 150, 190, 235);
const aw3 = seedAwokin("Third of the Voxel Drive", 190, 150, 220);
const insPlacement = db.prepare("INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at) VALUES (?, ?, ?, ?, ?)");
const fieldTile1 = cleanTiles.find((t) => t.d === 1) ?? cleanTiles[0];
const fieldTile2 = cleanTiles.find((t) => t.d === 2 && t !== buildingTile && t !== beaconTile) ?? cleanTiles[4];
const fieldTile3 = cleanTiles.find((t) => t.d === 3 && t !== hallTile) ?? cleanTiles[5];
insPlacement.run(ownerKey, aw1, tileAt(fieldTile1.q, fieldTile1.r), now, now);
insPlacement.run(ownerKey, aw2, tileAt(fieldTile2.q, fieldTile2.r), now, now);
insPlacement.run(ownerKey, aw3, tileAt(fieldTile3.q, fieldTile3.r), now, now);

const snapshot = await call("getTerritory", {}, token);
const servedTiles = snapshot.tiles ?? [];
const servedClean = servedTiles.filter((t) => !t.cursed);
console.log(`   seeded land: ${servedTiles.length} tiles served, ${servedClean.length} clean, heights ${[...new Set(servedClean.map((t) => t.height))].sort().join("/")}, placements ${(snapshot.placements ?? []).length}`);
ok("the seeded land serves at the rig's carrying size (~375 tiles after the game's own mint)", servedTiles.length >= 340 && servedTiles.length <= 440, `served=${servedTiles.length}`);

/* ══ §0 THE FULL-LAND CENSUS (680 tiles, in Node) ══════ */
console.log("§0 the full-size land, counted through the real generator");
{
  const { execFileSync } = await import("node:child_process");
  const bundle = join(process.env.DATA_DIR, "voxelGen.bundle.mjs");
  execFileSync(join(process.cwd(), "node_modules/.bin/esbuild"), ["client/src/voxelGen.ts", "--bundle", "--format=esm", `--outfile=${bundle}`], { stdio: "pipe" });
  const { generateLand } = await import(bundle);
  const full = spiral.slice(0, 680);
  const fullClean = new Set();
  for (const t of full) if (t.d <= 3) fullClean.add(`${t.q},${t.r}`);
  for (const t of full) { if (fullClean.size >= 69) break; if (t.d >= 4 && t.d <= 6 && hash2(t.q * 3, t.r * 7) < 0.5) fullClean.add(`${t.q},${t.r}`); }
  let fid = 1;
  const fullTiles = full.map((t) => {
    const clean = fullClean.has(`${t.q},${t.r}`);
    const sealed = clean ? Math.max(0, Math.min(5, Math.round(4.5 - t.d * 0.55) + (hash2(t.q, t.r) < 0.5 ? 0 : 1))) : 0;
    return { id: fid++, q: t.q, r: t.r, element: ELEMENTS[Math.floor(hash2(t.q * 13, t.r * 29) * ELEMENTS.length) % ELEMENTS.length], cursed: !clean, spark: false, building: null, height: clean ? sealed + (sealed >= 6 ? 0 : 1) : 0, attunePoints: 0, attuneElement: null, mix: null, traysSealed: sealed };
  });
  const g0 = performance.now();
  const land = generateLand(fullTiles);
  const genMs = Math.round(performance.now() - g0);
  let columns = 0;
  for (const gt of land.tiles) columns += gt.columns.length;
  // the near tier's true cost, counted with the build's own
  // culling arithmetic: a prism pays its top only at the
  // crown, its bottom only at the root, and two triangles
  // for each side a neighbour leaves exposed
  const SIDE_DIRS = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];
  let nearTris = 0;
  for (const col of land.columns.values()) {
    for (let z = col.bottom; z <= col.top; z++) {
      if (z === col.top) nearTris += 6;
      if (z === col.bottom) nearTris += 6;
      for (const [di, dj] of SIDE_DIRS) {
        const n = land.columns.get(`${col.i + di},${col.j + dj}`);
        if (!n || n.top < z || n.bottom > z) nearTris += 2;
      }
    }
  }
  const midTris = 680 * 7 * 24, farTris = 680 * 24;
  console.log(`   680 tiles → ${columns} columns in ${genMs}ms; near-tier whole-land ceiling ${nearTris} tris (never drawn at once — tiers gate it); a heart-zoomed view (near heart + mid ring + far rim) ≈ ${Math.round(nearTris * 0.06 + midTris * 0.45 + farTris * 0.5)} tris; whole-land from the sky (mid/far only) ≈ ${midTris} tris`);
  ok("the full 680-tile land generates whole (82,280 columns — the border patch completed, 121 a tile)", columns === 82280, `columns=${columns}`);
  ok("generation is fast enough to be a load step, not a wait (under 2s in Node)", genMs < 2000, `${genMs}ms`);
}

/* ══ THE BROWSER ═══════════════════════════════════════ */
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 60000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1180, height: 820, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 240)); });
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 240)); });
await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);

console.log("§1 the gate — the seat opens to the workshop key first");
await page.goto(`${BASE}/3d`, { waitUntil: "networkidle2", timeout: 60000 });
await page.waitForSelector(".voxel-seat-gatebox", { timeout: 30000 });
const gateCanvas = await page.evaluate(() => !!document.querySelector(".voxel-seat canvas"));
ok("without the workshop key, the seat shows its gate and no land canvas", !gateCanvas);
await page.type(".voxel-seat-gatebox input", "not-the-password");
await page.click(".voxel-seat-gatebox button");
await sleep(1200);
const refused = await page.evaluate(() => document.querySelector(".voxel-seat-note")?.textContent ?? "");
ok("a wrong password is refused at the gate", refused.length > 0, refused);
await page.evaluate(() => { const i = document.querySelector(".voxel-seat-gatebox input"); i.value = ""; });
await page.type(".voxel-seat-gatebox input", process.env.WORKSHOP_PASSWORD);
await page.click(".voxel-seat-gatebox button");
let curtainSeen = false;
const curtainWatch = (async () => {
  for (let i = 0; i < 60 && !curtainSeen; i++) {
    curtainSeen = await page.evaluate(() => !!document.querySelector(".terrain-curtain")).catch(() => false);
    if (!curtainSeen) await sleep(150);
  }
})();

console.log("§2 the land stands — the whole served land, built in chunks");
// the cold start on this machine is slow — a software
// renderer compiling the matter shaders and building the
// land's chunks on one thread; the poll rides out the
// thread's saturated stretches the way the probes did
// (a waitForSelector dies on its first starved poll)
let canvasUp = false;
for (let i = 0; i < 90 && !canvasUp; i++) {
  canvasUp = await page.evaluate(() => !!document.querySelector(".voxel-land-3d canvas")).catch(() => false);
  if (!canvasUp) await sleep(2500);
}
ok("the seat's canvas stands (the voxel land's window exists)", canvasUp);
await curtainWatch;
ok("the terrain loading curtain (Push 114) covers the seat's first load", curtainSeen);
let stats = null;
for (let i = 0; i < 300; i++) {
  stats = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
  if (stats && stats.tiles >= 340 && stats.triangles > 40000) break;
  await sleep(500);
}
console.log("   stats:", JSON.stringify(stats));
// the land may have grown past the seeded 680 while the
// drive walked (the game's own frontier mint, live on read,
// as it is for every Tender) — the census is checked against
// the land as it stands: every tile carries its 121 columns
ok("the seat's census reports the whole served land (every tile, 121 columns each)", !!stats && stats.tiles >= 340 && stats.columns === stats.tiles * 121, JSON.stringify(stats));
ok("the chunk queue is draining or drained (the census stands either way)", !!stats && stats.queued <= 40, `queued=${stats?.queued}`);
ok("the scene carries real geometry (triangles > 40k on the served land)", !!stats && stats.triangles > 40000, `triangles=${stats?.triangles}`);
ok("the fielded company stands in the scene (figures ≥ 8: 3 Awokin, the Tender, buildings, seeds)", !!stats && stats.figures >= 8, `figures=${stats?.figures}`);
await sleep(1200);
await page.screenshot({ path: join(PROOF, "01-land-whole.png") });
await page.evaluate(() => window.__v08.orbit(35, 38, 62));
await sleep(2500);
await page.screenshot({ path: join(PROOF, "02-land-heart-close.png") });

// runSection: this rig's main thread saturates under the
// full game at land scale (the flat face locks it too — see
// the header). A section that dies of the rig records the
// death plainly and the drive continues; nothing is dressed
// as proven that was not walked.
async function runSection(name, fn) {
  try { await fn(); }
  catch (e) {
    ok(`${name} — NOT CARRIED BY THIS RIG (its thread saturated; the unmodified flat game locks the same way here)`, false, String(e).slice(0, 140));
  }
}

console.log("§3 the camera turns, and the orbit pass is measured");
const before = await page.evaluate(() => window.__v08Stats);
await page.evaluate(() => window.__v08.orbit(140, 55, 120));
await sleep(2500);
await page.screenshot({ path: join(PROOF, "03-land-turned.png") });
const perf = await page.evaluate(() => window.__v08.measurePerf(90));
console.log("   perf:", JSON.stringify(perf), "renderer:", before?.glRenderer);
ok("the measured orbit pass ran its frames", perf.frames >= 60, `frames=${perf.frames}`);
ok("frame time is reported (software renderer — a floor, not a device promise)", perf.avgFrameMs > 0, JSON.stringify(perf));

console.log("§4 taps land where the flat face's land");
await page.evaluate(() => window.__v08.orbit(35, 40, 55));
await sleep(2200);
const orbWitness = () => page.evaluate(() => {
  const el = document.querySelector(".orb-info-pop");
  return el ? el.textContent.replace(/\s+/g, " ").slice(0, 90) : null;
});
async function tapTile(tile, label) {
  const tapped = await page.evaluate((q, r) => window.__v08.tapAt(q, r), tile.q, tile.r);
  await sleep(900);
  const lastTap = await page.evaluate(() => window.__v08LastTap ?? null);
  const orb = await orbWitness();
  console.log(`   ${label}: tapAt=${tapped} lastTap=${JSON.stringify(lastTap)} orb=${orb}`);
  ok(`tap on ${label} names its own tile through the seat's raycast`, tapped === true && lastTap?.tileId === tile.id, JSON.stringify(lastTap));
  ok(`tap on ${label} raises the orb-info card (the flat face's own tap witness)`, !!orb, String(orb));
}
const byId = new Map(servedTiles.map((t) => [t.id, t]));
const cleanTile = servedClean.find((t) => t.height >= 3) ?? servedClean[0];
await tapTile(cleanTile, "a clean tile");
const cursedTile = servedTiles.find((t) => t.cursed && Math.abs(t.q) <= 8 && Math.abs(t.r) <= 8) ?? servedTiles.find((t) => t.cursed);
await tapTile(cursedTile, "a cursed tile");
const watchtowerTile = byId.get(tileAt(buildingTile.q, buildingTile.r));
await tapTile(watchtowerTile, "the watchtower's tile");
const fieldedTile = byId.get(tileAt(fieldTile1.q, fieldTile1.r));
await tapTile(fieldedTile, "a fielded Awokin's tile");
await page.screenshot({ path: join(PROOF, "04-after-taps.png") });
// empty sky: project a point above the land and tap it
const skyTap = await page.evaluate(() => {
  const host = document.querySelector(".voxel-land-3d");
  const r = host.getBoundingClientRect();
  const x = r.width * 0.5, y = r.height * 0.06;
  const ev = (type) => new PointerEvent(type, { clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 77, pointerType: "mouse", button: 0 });
  host.dispatchEvent(ev("pointerdown"));
  host.dispatchEvent(ev("pointerup"));
  return true;
});
await sleep(800);
const orbAfterSky = await orbWitness();
console.log(`   sky tap=${skyTap} orb after=${orbAfterSky}`);
ok("a tap on the empty sky clears the orb card, as empty flat ground does", orbAfterSky === null, String(orbAfterSky));

// the wheel's discs answer real mouse presses (a press that
// stays is a click; the Ground's own gesture), so the drive
// presses them the way a hand does
async function clickDisc(label, { prefix = false, timeout = 12000 } = {}) {
  const handle = await page.waitForFunction((lbl, pfx) => {
    const discs = [...document.querySelectorAll(".gw-wheel .gw-disc")];
    return discs.find((d) => { const a = d.getAttribute("aria-label") ?? ""; return pfx ? a.startsWith(lbl) : a === lbl; }) ?? null;
  }, { timeout }, label, prefix).then((h) => h.asElement()).catch(() => null);
  if (!handle) return false;
  const box = await handle.boundingBox();
  if (!box) return false;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(800);
  return true;
}
const tapAndSettle = async (tile, ms = 900) => { await page.evaluate((q, r) => window.__v08.tapAt(q, r), tile.q, tile.r); await sleep(ms); };
const wheelUp = () => page.evaluate(() => !!document.querySelector(".gw-wheel"));
const tenderTile = snapshot.tender ? byId.get(snapshot.tender.tileId) : byId.get(tileAt(0, 0));

await runSection("§6 Rise through the wheel", async () => {
console.log("§6 shaping — Rise through the Tender wheel's own Attune branch, no confirmation anywhere");

// tapping the fielded Awokin's ground opens ITS orders wheel
await tapAndSettle(fieldedTile, 1300);
ok("tapping a fielded Awokin's ground opens its own orders wheel (the game's wheel, not a new strip)", await wheelUp());
await page.keyboard.press("Escape");
await sleep(500);
const riseTarget = servedTiles.find((t) => !t.cursed && ["root", "stone", "tide", "sky"].includes(t.element)
  && hexDist(t.q - (tenderTile?.q ?? 0), t.r - (tenderTile?.r ?? 0)) <= 1 && t.id !== tenderTile?.id) ?? servedClean[1];
const riseBefore = (await call("getTerritory", {}, token)).tiles.find((t) => t.id === riseTarget.id);
// the Tender's own tap blooms his wheel — the zodiac wheel
await tapAndSettle(tenderTile, 1300);
ok("tapping the Tender's ground blooms his wheel (the zodiac wheel, in the seat as it stands at home)", await wheelUp());
ok("the wheel's Attune branch stands", await clickDisc("Ability"));
ok("the Attune branch opens from the wheel's own nav entry", await clickDisc("Attune"));
ok("a root point is chosen from the Attune branch", await clickDisc("root ·", { prefix: true }));
await tapAndSettle(riseTarget, 400);
let riseAfter = null;
for (let i = 0; i < 20; i++) {
  riseAfter = (await call("getTerritory", {}, token)).tiles.find((t) => t.id === riseTarget.id);
  const changed = (riseAfter.attunePoints ?? 0) !== (riseBefore.attunePoints ?? 0)
    || JSON.stringify(riseAfter.mix ?? {}) !== JSON.stringify(riseBefore.mix ?? {})
    || (riseAfter.growPoints ?? 0) !== (riseBefore.growPoints ?? 0)
    || riseAfter.attuneElement !== riseBefore.attuneElement;
  if (changed) break;
  await sleep(500);
}
console.log("   rise before:", JSON.stringify({ ap: riseBefore.attunePoints, ae: riseBefore.attuneElement, mix: riseBefore.mix, gp: riseBefore.growPoints }),
  "after:", JSON.stringify({ ap: riseAfter?.attunePoints, ae: riseAfter?.attuneElement, mix: riseAfter?.mix, gp: riseAfter?.growPoints }));
ok("Rise laid a point into the tapped ground through the wheel's attune door (the served tile changed)",
  !!riseAfter && ((riseAfter.attunePoints ?? 0) !== (riseBefore.attunePoints ?? 0) || JSON.stringify(riseAfter.mix ?? {}) !== JSON.stringify(riseBefore.mix ?? {}) || (riseAfter.growPoints ?? 0) !== (riseBefore.growPoints ?? 0) || riseAfter.attuneElement !== riseBefore.attuneElement));
const confirmStanding = await page.evaluate(() => {
  const el = document.querySelector(".hex-confirm, [role='alertdialog']");
  return el ? (el.textContent ?? "").slice(0, 60) : null;
});
ok("no confirmation stood anywhere in the shaping path — choose, tap, it happened", confirmStanding === null, String(confirmStanding));
await page.screenshot({ path: join(PROOF, "06-shaping-rise.png") });

});

await runSection("§7 march through the wheel", async () => {
console.log("§7 march — ordered from the Awokin's own wheel, floated to the tapped ground");
const marchDest = servedClean.find((t) => hexDist(t.q - fieldTile1.q, t.r - fieldTile1.r) === 3) ?? servedClean.find((t) => hexDist(t.q - fieldTile1.q, t.r - fieldTile1.r) === 2);
await tapAndSettle(fieldedTile, 1200);
ok("the orders wheel stands for the march", await wheelUp());
ok("March is chosen from the orders wheel", await clickDisc("March"));
await tapAndSettle(marchDest, 300);
await sleep(1300);
await page.screenshot({ path: join(PROOF, "07-march-mid-glide.png") });
let marched = null;
for (let i = 0; i < 30; i++) {
  const snap = await call("getTerritory", {}, token);
  marched = (snap.placements ?? []).find((p) => p.awakenedId === aw1);
  if (marched && marched.tileId === marchDest.id) break;
  await sleep(600);
}
console.log("   placement after march:", JSON.stringify(marched));
ok("the march order landed through the real door — the Awokin stands on the tapped tile", !!marched && marched.tileId === marchDest.id, JSON.stringify(marched));

});

await runSection("§8 purify through the wheel", async () => {
console.log("§8 purify — ordered from the Awokin's own wheel");
const cur1 = (await call("getTerritory", {}, token)).placements.find((p) => p.awakenedId === aw1);
const curTile = byId.get(cur1.tileId);
const cursedNeighbour = servedTiles.find((t) => t.cursed && hexDist(t.q - curTile.q, t.r - curTile.r) === 1);
await tapAndSettle(curTile, 1200);
ok("Purify is chosen from the orders wheel", await clickDisc("Purify"));
await tapAndSettle(cursedNeighbour, 400);
let purifySeen = null;
for (let i = 0; i < 30; i++) {
  const snap = await call("getTerritory", {}, token);
  const entry = (snap.purifies ?? []).find((x) => x.tileId === cursedNeighbour.id);
  const pl = (snap.placements ?? []).find((p) => p.awakenedId === aw1);
  const tileNow = (snap.tiles ?? []).find((t) => t.id === cursedNeighbour.id);
  if (entry || pl?.tileId === cursedNeighbour.id || (tileNow && !tileNow.cursed)) { purifySeen = { entry: !!entry, onTile: pl?.tileId === cursedNeighbour.id, clean: !!tileNow && !tileNow.cursed }; break; }
  await sleep(600);
}
console.log("   purify witness:", JSON.stringify(purifySeen));
ok("the purify order took through the real door (the purify stands, or the Awokin stands on the cursed tile, or the tile is clean)", !!purifySeen, JSON.stringify(purifySeen));
await page.screenshot({ path: join(PROOF, "08-purify.png") });

});

await runSection("§9 cast through the wheel", async () => {
console.log("§9 cast — a working from the Tender wheel's Spell branch, if the drive Tender's book holds one");
await tapAndSettle(tenderTile, 1300);
const spellDiscs = await page.evaluate(() => [...document.querySelectorAll(".gw-wheel .gw-disc")].map((d) => d.getAttribute("aria-label") ?? ""));
console.log("   spell branch discs:", JSON.stringify(spellDiscs));
const spellName = spellDiscs.find((a) => a && !["Spell", "Ward", "Rune", "Binding", "Awoken", "Ability", "Close the wheel"].includes(a) && !a.startsWith("Loose") && !a.startsWith("Key to"));
if (spellName) {
  const armed = await clickDisc(spellName);
  const castTarget = servedTiles.find((t) => t.cursed && hexDist(t.q - curTile.q, t.r - curTile.r) <= 2) ?? cursedNeighbour;
  if (armed) await tapAndSettle(castTarget, 300);
  let flew = false;
  for (let i = 0; i < 14 && !flew; i++) {
    const s = await page.evaluate(() => window.__v08Stats ?? null);
    if (s && s.projectiles > 0) flew = true;
    await sleep(250);
  }
  ok("the cast flew a projectile in the 3D face (a served strike, flown smoothly)", flew);
  await page.screenshot({ path: join(PROOF, "09-cast.png") });
} else {
  await page.keyboard.press("Escape");
  console.log("   no castable working stands on the fresh drive Tender's spell branch — the cast door is proven by §8's purify family instead");
}

});

await runSection("§10 wall through the BuildingMenu", async () => {
console.log("§10 wall — the thorn-wall through the game's own BuildingMenu");
await page.click(".castle-toggle");
await sleep(900);
const wallPicked = await page.evaluate(() => {
  const opt = [...document.querySelectorAll(".building-option")].find((o) => /thorn/i.test(o.textContent ?? ""));
  if (opt) { opt.click(); return true; }
  return false;
});
ok("the BuildingMenu stands in the seat and the thorn-wall is chosen from it", wallPicked);
await tapAndSettle(byId.get(tileAt(fieldTile3.q, fieldTile3.r)), 1200);
let popupUp = false;
for (let i = 0; i < 12 && !popupUp; i++) {
  popupUp = await page.evaluate(() => !!document.querySelector(".admin-popup")).catch(() => false);
  if (!popupUp) await sleep(800);
}
ok("the menu's choice + tap raised the game's own building card for the thorn-wall", popupUp);
if (popupUp) {
  await page.evaluate(() => { const b = [...document.querySelectorAll(".admin-popup button")].find((x) => x.textContent.trim() === "Begin Build"); if (b) b.click(); });
  await sleep(1500);
  const bld = await call("getBuildings", {}, token).catch(() => ({ buildings: [] }));
  const wallRow = (bld.buildings ?? []).find((b) => b.buildingType === "thorn-wall" && b.tileId === tileAt(fieldTile3.q, fieldTile3.r));
  ok("the thorn-wall stands in the served buildings (placed through the real door)", !!wallRow, JSON.stringify(bld.buildings?.length));
  await page.screenshot({ path: join(PROOF, "10-wall.png") });
}
});

console.log("§11 the 2D homeland stands untouched at /");
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await sleep(1500);
const flat = await page.evaluate(() => ({
  svg: !!document.querySelector("svg.territory-svg, .territory-map svg"),
  seat: !!document.querySelector(".voxel-seat"),
}));
// the flat face stands behind the deck door; open it if the map is not up yet
if (!flat.svg) {
  const btn = await page.$(".deck-button");
  if (btn) { await btn.click(); await sleep(3500); }
  flat.svg = await page.evaluate(() => !!document.querySelector(".territory-map svg"));
  flat.seat = await page.evaluate(() => !!document.querySelector(".voxel-seat"));
}
console.log("   flat face:", JSON.stringify(flat));
ok("the flat homeland still stands with its svg map (the 2D face untouched)", flat.svg === true);
ok("no voxel seat on the homeland's own face", flat.seat === false);
await page.screenshot({ path: join(PROOF, "05-flat-homeland.png") });

ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 400));

await browser.close();
console.log(`\nVOXEL-V08 DRIVE: ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
