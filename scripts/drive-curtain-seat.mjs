// drive-curtain-seat — THE CURTAIN IN THE SEAT (the stall
// fix, 2026-12-06). Background: the 3D build stands as its
// own version beside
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
  ok("the full 680-tile land generates whole (61,880 columns)", columns === 61880, `columns=${columns}`);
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

/* ══ THE CURTAIN PROOF (the stall of 2026-12-06) ════════
   Nigel, on a desktop PC: the seat's loading bar stood at
   halfway (the world-data step) for minutes before landing.
   The diagnosis: the seat's curtain was paced by the FLAT
   face's faces step — the mix-layer priming callbacks and
   the stage-art read — which the voxel land does not need
   and whose completion queues behind the voxel build's own
   saturation of the main thread. The fix paces the seat's
   curtain by the seat's own readiness (the land standing,
   reported by VoxelLand3D) and adds a watchdog on both
   faces: if the covered view is standing, the curtain lifts
   whatever the progress signals say.
   §1 the seat with the art pipeline WITHHELD (the stage-art
      read hung, the layer textures aborted): the old pacing
      could never lift here; the fixed curtain must lift,
      paced by the seat's own load.
   The seat's ordinary road (nothing withheld) and the flat
   face's watchdog proof run on their own light rig (a fresh
   Tender's small land): scripts/drive-curtain-watchdog.mjs
   §W3 and §W1–§W2. On the big land here, the seat's frame
   rate in this rig collapses once the land stands
   (SwiftShader; ~0.2fps measured), so an unobstructed
   crossing on the big land cannot be watched to its end
   here — §1 above is the big land's proof, on the road
   that matters: the one where the old pacing never lifted
   at all.
   Each section runs in a FRESH browser: a standing voxel
   land keeps its render loop (and this rig's CPUs) forever,
   and a saturated sibling renderer starves even the
   browser's own target creation (measured 2026-12-06).
   CURTAIN_SECTIONS=2 runs a subset (the head's seeding
   and census always run). Reads ride out the thread's
   saturated stretches: a read that times out is a gap in
   the series, never a state. */

const SECTIONS = (process.env.CURTAIN_SECTIONS ?? "1").split(",");
const want = (n) => SECTIONS.includes(n);
const LAUNCH_ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
async function hardClose(b) {
  if (!b) return;
  try { await Promise.race([b.close(), sleep(15000)]); } catch { /* fall through to the kill */ }
  try { b.process()?.kill("SIGKILL"); } catch { /* already gone */ }
}
async function freshPage() {
  const b = await puppeteer.launch({ headless: true, protocolTimeout: 60000, args: LAUNCH_ARGS });
  const p = await b.newPage();
  await p.setViewport({ width: 1180, height: 820, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
  return { b, p };
}

const readCurtain = (p) => p.evaluate(() => {
  const c = document.querySelector(".terrain-curtain");
  const fill = document.querySelector(".terrain-curtain-fill");
  return {
    curtain: !!c,
    fill: fill ? fill.style.width : null,
    canvas: !!document.querySelector(".voxel-land-3d canvas"),
    stats: window.__v08Stats ? { tiles: window.__v08Stats.tiles, queued: window.__v08Stats.queued } : null,
    svgG: (() => { const s = document.querySelector(".territory-view svg"); return s ? s.getElementsByTagName("g").length : 0; })(),
  };
}).catch(() => null);

/* Watch a page's curtain until it lifts (a successful read
   with no curtain, after a successful read with one) or the
   budget runs out. Returns the sampled series. */
async function watchCurtain(p, budget) {
  const series = [];
  let sawCurtain = false, lifted = false;
  const t0 = Date.now();
  for (let i = 0; i < budget; i++) {
    const s = await readCurtain(p);
    const rel = Math.round((Date.now() - t0) / 100) / 10;
    if (s) {
      series.push(`${rel}s:fill=${s.fill} curtain=${s.curtain} canvas=${s.canvas} stats=${s.stats ? s.stats.tiles + "/" + s.stats.queued : "-"} svgG=${s.svgG}`);
      if (s.curtain) sawCurtain = true;
      else if (sawCurtain) { lifted = true; break; }
    } else {
      series.push(`${rel}s:(read starved)`);
    }
    await sleep(2500);
  }
  return { series, sawCurtain, lifted };
}

/* Withhold the flat face's art pipeline: the stage-art read
   hangs forever (its request is never answered) and the mix
   layer textures are refused. Everything else flows. */
async function withholdArtPipeline(p) {
  await p.setRequestInterception(true);
  p.on("request", (req) => {
    const u = req.url();
    if (u.includes("getTerrainArt")) return; // never answered: the read never settles
    if (u.includes("terrain-layer")) { req.abort().catch(() => {}); return; }
    req.continue().catch(() => {});
  });
}

async function unlockSeat(p) {
  await p.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 60000 });
  /* the gate box, polled by hand — waitForSelector's 30s
     starved on this rig's loaded boots (measured 2026-12-06) */
  let gate = false;
  for (let i = 0; i < 40 && !gate; i++) {
    gate = await p.evaluate(() => !!document.querySelector(".voxel-seat-gatebox input")).catch(() => false);
    if (!gate) await sleep(2500);
  }
  if (!gate) throw new Error("the seat's gate box never stood");
  await p.type(".voxel-seat-gatebox input", process.env.WORKSHOP_PASSWORD);
  await p.click(".voxel-seat-gatebox button");
}

if (want("1")) {
  console.log("§1 the seat, art pipeline withheld — the curtain must lift on the seat's own readiness");
  await withholdArtPipeline(page);
  await unlockSeat(page);
  const w1 = await watchCurtain(page, 110);
  console.log("   series:\n   " + w1.series.join("\n   "));
  ok("§1 the curtain stood over the seat's load", w1.sawCurtain);
  ok("§1 the curtain LIFTED with the flat face's art pipeline withheld (paced by the seat, not the flat faces)", w1.lifted);
  const stats1 = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
  ok("§1 the land stands whole behind the lifted curtain (census: tiles ≥ 340, queue drained)", !!stats1 && stats1.tiles >= 340 && stats1.queued === 0, JSON.stringify(stats1));
  await page.screenshot({ path: join(PROOF, "curtain-01-seat-lifted.png") }).catch(() => {});
  await hardClose(browser);
}

console.log(`\nCURTAIN DRIVE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
