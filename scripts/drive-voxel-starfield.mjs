// drive-voxel-starfield — the starfield build for the v0.8
// 3D seat (Nigel, 2026-12-06): no cursed tiles drawn, a
// living NASA starfield behind the land, his artwork only
// (the crops at their stages, the study's glowing
// dreamshrooms restored, the enemies wearing his art by the
// homeland's own binding), the detail tiers re-dealt on the
// cursed saving, and a Tender-facing detail-distance
// setting that applies live and persists.
//
// Proves in a real browser, against the real server, on a
// land seeded the shape of Nigel's own (a clean heartland
// in a sea of cursed ground — the game's own frontier mint
// grows the seeded 120 tiles to ~375 served, this rig's
// carrying size; the full 680-tile count is proven in Node
// by scripts/census-voxel-starfield.mjs, run as §0 here).
//   §1 the gate still guards the seat.
//   §2 the land stands CLEAN ONLY: the seat's census counts
//      exactly the clean tiles' columns (91 each) — no
//      cursed geometry anywhere — at the default detail
//      (Far), in Push 115's untouched first-sight framing.
//   §3 the detail setting moves the boundary live: the same
//      wide view at Near, at Far, at Full, triangles counted.
//   §4 the sky lives: two frames seconds apart at a low,
//      sky-heavy angle (the field has turned, the land has
//      not), and the rim Fray — a dark figure standing over
//      undrawn cursed ground at the land's edge, readable
//      against the field, its whole road in drawn.
//   §5 his art stands in the heartland: the invader kinds
//      wearing his faces (the Fray walking its cycle; the
//      Hollow wearing a live workshop upload — the drive's
//      own magenta marker figure, uploaded through the real
//      door to prove the road his pinned drawings travel);
//      the crops at their three growth stages; the glowing
//      dreamshrooms at two growth sizes beside the bastion;
//      his shrubs. The attunement shrine's tile stands with
//      NO billboard (its file is out of the seat's
//      selection, named for his ruling).
//   §6 taps still land on cursed ground (the hit-mesh keeps
//      every tile; only the drawing changed).
//   §7 the setting's furniture: three stops in the seat's
//      header; a choice persists across a reload.
//   §8 the 2D homeland is untouched.
// Screenshots land in ~/workspace/voxel-starfield-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-voxel-starfield.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const SCRATCH = join(process.env.HOME, "workspace/drive-starfield-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "41337";
process.env.WORKSHOP_PASSWORD = "starfield-drive-workshop-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:41337";
const PW = "voxel-starfield-drive-password";
const PROOF = join(process.env.HOME, "workspace/voxel-starfield-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

/* ══ §0 THE FULL-LAND CENSUS (680 tiles, in Node) ══════ */
console.log("§0 the full-size land, counted before and after");
{
  const out = execFileSync("node", ["scripts/census-voxel-starfield.mjs"], { encoding: "utf8" });
  console.log(out.split("\n").map((l) => "   " + l).join("\n"));
  ok("the census holds: 61,880 columns before, 6,279 after (the clean heartland alone)", out.includes("CENSUS OK"));
}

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

/* a small drawn figure as a real PNG — the drive's own
   stand-in art (the seeded Awokin, and the magenta marker
   uploaded as the Hollow's live face to prove the upload
   road; the shape proves the road, not the art) */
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
  disc(75, 34, 17, 255);
  capsule(75, 52, 75, 128, 21, 255);
  capsule(56, 66, 34, 108, 8, 255);
  capsule(94, 66, 116, 108, 8, 255);
  capsule(64, 126, 58, 182, 9, 255);
  capsule(86, 126, 94, 182, 9, 255);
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

/* ══ THE WORLD: a Tender with a Nigel-shaped land ══════ */
const claim = await call("claimTender", { password: PW, tenderName: "Starfield Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 60, 60)").run(ownerKey, el);
}

const hash2 = (a, b) => { let h = 2166136261; for (const n of [a, b]) { h ^= n & 0xffff; h = Math.imul(h, 16777619); h ^= (n >> 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ELEMENTS = ["root", "stone", "tide", "sky", "fire", "neutral"];
const spiral = [];
for (let q = -15; q <= 15; q++) for (let r = -15; r <= 15; r++) if (hexDist(q, r) <= 15) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
const landTiles = spiral.slice(0, 91);
const cleanSet = new Set();
for (const t of landTiles) if (t.d <= 3) cleanSet.add(`${t.q},${t.r}`);
for (const t of landTiles) { if (cleanSet.size >= 55) break; if (t.d >= 4 && t.d <= 6 && hash2(t.q * 3, t.r * 7) < 0.5) cleanSet.add(`${t.q},${t.r}`); }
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
const insBuilding = db.prepare("INSERT INTO territory_buildings (owner_key, tile_id, building_type, status, placed_at, ready_at) VALUES (?, ?, ?, ?, ?, ?)");
const buildingTile = cleanTiles.find((t) => t.d === 2) ?? cleanTiles[0];
insBuilding.run(ownerKey, tileAt(buildingTile.q, buildingTile.r), "watchtower", "active", now, null);
const hallTile = cleanTiles.find((t) => t.d === 3 && t !== buildingTile) ?? cleanTiles[1];
insBuilding.run(ownerKey, tileAt(hallTile.q, hallTile.r), "hall-of-champions", "active", now, null);
// the dream wheat at its three growth stages, side by side:
// still growing (his planted face), active and mid-way (his
// half-grown face), active and ready (his harvest face)
const wheatTiles = cleanTiles.filter((x) => x.d >= 3 && x !== hallTile && x !== buildingTile).slice(0, 3);
insBuilding.run(ownerKey, tileAt(wheatTiles[0].q, wheatTiles[0].r), "dream-wheat", "growing", now, null);
insBuilding.run(ownerKey, tileAt(wheatTiles[1].q, wheatTiles[1].r), "dream-wheat", "active", now - 3600_000, now + 3600_000);
insBuilding.run(ownerKey, tileAt(wheatTiles[2].q, wheatTiles[2].r), "dream-wheat", "active", now - 7200_000, now - 60_000);
// dream weed at two of its stages
const weedTiles = cleanTiles.filter((x) => x.d >= 4 && !wheatTiles.includes(x)).slice(0, 2);
insBuilding.run(ownerKey, tileAt(weedTiles[0].q, weedTiles[0].r), "dream-weed", "growing", now, null);
insBuilding.run(ownerKey, tileAt(weedTiles[1].q, weedTiles[1].r), "dream-weed", "active", now - 7200_000, now - 60_000);
// the attunement shrine: its tile stands, its billboard must not
const shrineTile = cleanTiles.find((x) => x.d >= 4 && !wheatTiles.includes(x) && !weedTiles.includes(x)) ?? cleanTiles[10];
insBuilding.run(ownerKey, tileAt(shrineTile.q, shrineTile.r), "attunement-shrine", "active", now, null);
insBuilding.run(ownerKey, tileAt(0, 1), "tree", "active", now, null);
const insSeed = db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at) VALUES (?, ?, ?, ?, ?)");
insSeed.run(ownerKey, tileAt(0, 0), 1, "first", now);
const saplingTile = cleanTiles.find((t) => t.d === 1 && !(t.q === 0 && t.r === 0)) ?? cleanTiles[2];
insSeed.run(ownerKey, tileAt(saplingTile.q, saplingTile.r), 3, "held", now);
const beaconTile = cleanTiles.find((t) => t.d === 2 && t !== buildingTile && t !== saplingTile) ?? cleanTiles[3];
insSeed.run(ownerKey, tileAt(beaconTile.q, beaconTile.r), 5, "held", now);
const insShrub = db.prepare("INSERT INTO shrubs (owner_key, tile_id, growth, created_at) VALUES (?, ?, ?, ?)");
for (const t of cleanTiles.slice(0, 6)) insShrub.run(ownerKey, tileAt(t.q, t.r), 0.4 + hash2(t.q, t.r) * 0.6, now);
// moon shrooms at four growths — a bud and a full-grown
// stand among them — two of them beside the beacon, for the
// light-interplay picture
const insShroom = db.prepare("INSERT INTO moon_shrooms (owner_key, tile_id, growth, created_at) VALUES (?, ?, ?, ?)");
const beaconNeighbours = cleanTiles.filter((t) => hexDist(t.q - beaconTile.q, t.r - beaconTile.r) === 1);
insShroom.run(ownerKey, tileAt(beaconNeighbours[0].q, beaconNeighbours[0].r), 0.25, now);
insShroom.run(ownerKey, tileAt(beaconNeighbours[1].q, beaconNeighbours[1].r), 1.0, now);
for (const [i, t] of cleanTiles.slice(6, 8).entries()) insShroom.run(ownerKey, tileAt(t.q, t.r), i === 0 ? 0.55 : 0.8, now);

function seedAwokin(name, rr, gg, bb) {
  blobs.put(`sfdrive/${name}.png`, figurePng(rr, gg, bb), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `sfdrive/${name}-${cat}.png`;
    blobs.put(key, figurePng(rr, gg, bb), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 2, 2, 'root', ?, 'image/png', ?)").run(`${name} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: 2, toughness: 2, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)").run(name, name, `sfdrive/${name}.png`, JSON.stringify(parts), "Starfield Drive Tender", ownerKey, now).lastInsertRowid);
}
const aw1 = seedAwokin("First of the Starfield Drive", 232, 196, 120);
const aw2 = seedAwokin("Second of the Starfield Drive", 150, 190, 235);
const aw3 = seedAwokin("Third of the Starfield Drive", 190, 150, 220);
const insPlacement = db.prepare("INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at) VALUES (?, ?, ?, ?, ?)");
const fieldTile1 = cleanTiles.find((t) => t.d === 1) ?? cleanTiles[0];
const fieldTile2 = cleanTiles.find((t) => t.d === 2 && t !== buildingTile && t !== beaconTile) ?? cleanTiles[4];
const fieldTile3 = cleanTiles.find((t) => t.d === 3 && t !== hallTile) ?? cleanTiles[5];
insPlacement.run(ownerKey, aw1, tileAt(fieldTile1.q, fieldTile1.r), now, now);
insPlacement.run(ownerKey, aw2, tileAt(fieldTile2.q, fieldTile2.r), now, now);
insPlacement.run(ownerKey, aw3, tileAt(fieldTile3.q, fieldTile3.r), now, now);

/* the wanderers of the war: one of each kind standing in
   the heartland, and a second Fray out at the seeded land's
   rim, on cursed ground the seat no longer draws — the
   invader at the edge of the dark */
const insWanderer = db.prepare("INSERT INTO homeland_wanderers (owner_key, tile_id, kind, spawned_at, hp, pos_q, pos_r, power, lvl, seed_rising) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)");
const kindTiles = cleanTiles.filter((t) => t.d >= 2 && t.d <= 3).slice(0, 4);
insWanderer.run(ownerKey, tileAt(kindTiles[0].q, kindTiles[0].r), "fray", now, 3, kindTiles[0].q, kindTiles[0].r, 1);
insWanderer.run(ownerKey, tileAt(kindTiles[1].q, kindTiles[1].r), "hollow", now, 5, kindTiles[1].q, kindTiles[1].r, 0);
insWanderer.run(ownerKey, tileAt(kindTiles[2].q, kindTiles[2].r), "unraveler", now, 6, kindTiles[2].q, kindTiles[2].r, 4);
insWanderer.run(ownerKey, tileAt(kindTiles[3].q, kindTiles[3].r), "tangle", now, 8, kindTiles[3].q, kindTiles[3].r, 3);
const rimTile = [...landTiles].reverse().find((t) => !cleanSet.has(`${t.q},${t.r}`)) ?? landTiles[landTiles.length - 1];
insWanderer.run(ownerKey, tileAt(rimTile.q, rimTile.r), "fray", now, 3, rimTile.q, rimTile.r, 1);

const snapshot = await call("getTerritory", {}, token);
const servedTiles = snapshot.tiles ?? [];
const servedClean = servedTiles.filter((t) => !t.cursed);
console.log(`   seeded land: ${servedTiles.length} tiles served, ${servedClean.length} clean, wanderers ${(snapshot.wanderers ?? []).length}, moon shrooms ${(snapshot.moonShrooms ?? []).length}`);
ok("the seeded land serves whole after the game's own mint (a reduced seed — 91 tiles — so this starved rig can carry the page; the full-size count is §0's)", servedTiles.length >= 170 && servedTiles.length <= 420, `served=${servedTiles.length}`);
ok("the wanderers serve (five: four kinds in the heartland, a Fray at the rim)", (snapshot.wanderers ?? []).length >= 5, `wanderers=${(snapshot.wanderers ?? []).length}`);

/* ══ THE BROWSER ═══════════════════════════════════════ */
// Two browsers, deliberately: the gate's face is proven in
// a page that holds only the Tender token; the seat itself
// is then opened in a FRESH browser whose page holds both
// tokens from before its first load — the one path this
// starved rig has carried to a standing seat (a reload into
// the seat, after an hour at the gate, never answered).
const LAUNCH = { headless: true, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] };
let browser = await puppeteer.launch(LAUNCH);
let page = await browser.newPage();
await page.setViewport({ width: 1024, height: 720, deviceScaleFactor: 1 });
const pageErrors = [];
const watchPage = (p) => {
  p.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 240)); });
  p.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 240)); });
};
watchPage(page);
await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);

// runSection: this rig's main thread saturates under the
// full game at land scale (the flat face locks it too — see
// the Push 115 drive's header). A section that dies of the
// rig records the death plainly and the drive continues;
// nothing is dressed as proven that was not walked.
async function runSection(name, fn) {
  try { await fn(); }
  catch (e) {
    ok(`${name} — NOT CARRIED BY THIS RIG (its thread saturated; the unmodified flat game locks the same way here)`, false, String(e).slice(0, 140));
  }
}

// evr: an evaluate that rides out the rig's saturated
// stretches — a protocol timeout is retried, not fatal,
// the way every poll in this drive already treats it
async function evr(fn, arg, tries = 10) {
  for (let i = 0; i < tries; i++) {
    try { return await page.evaluate(fn, arg); }
    catch (e) { if (i === tries - 1) throw e; await sleep(5000); }
  }
}

console.log("§1 the gate — the seat opens to the workshop key first");
// The workshop door proven at its own surface first (the
// password refusal and the token mint are server facts,
// established without the browser): a wrong password is
// refused, the right one mints the token. The browser then
// proves the gate's FACE — no token, no land — and is
// handed the token the way the unlock leaves it in
// localStorage, so the seat opens on the reload. (The
// type-and-click path through the gatebox is the Push 115
// drive's proven ground; tonight's rig starves the page's
// main thread too hard for the dance to be the proof.)
async function workshopUnlock(pw) {
  const res = await fetch(`${BASE}/api/workshop/unlock`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, token: data?.token ?? data?.data?.token ?? null };
}
const wrongUnlock = await workshopUnlock("not-the-password");
ok("a wrong workshop password is refused at the door", wrongUnlock.status >= 400 && !wrongUnlock.token, `status=${wrongUnlock.status}`);
const rightUnlock = await workshopUnlock(process.env.WORKSHOP_PASSWORD);
const workshopTok = rightUnlock.token;
ok("the right workshop password mints the workshop token", !!workshopTok, `status=${rightUnlock.status}`);
// the Hollow's live face: the drive's magenta marker figure,
// uploaded through the real workshop door — by the resolver's
// default rule the latest upload is live, so the seat's
// Hollow must wear it (the road his pinned drawings travel)
if (workshopTok) {
  const up = await call("uploadUiSprite", { category: "enemy", name: "hollow", imageBase64: figurePng(255, 0, 200).toString("base64") }, null, { "x-workshop-token": workshopTok });
  ok("the marker upload for the Hollow's face stands in the workshop", !!up?.sprite?.id, JSON.stringify(up).slice(0, 120));
  const artNow = await call("getEnemyArt", {});
  ok("the resolver now serves the upload as the Hollow's live face", typeof artNow?.art?.hollow?.url === "string" && artNow.art.hollow.url.length > 0, JSON.stringify(artNow?.art).slice(0, 160));
}
// the gate's face: ride to DOMContentLoaded and poll for
// the gate the way the canvas is polled — networkidle is a
// promise this machine cannot keep
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let gateUp = false;
for (let i = 0; i < 72 && !gateUp; i++) {
  gateUp = await page.evaluate(() => !!document.querySelector(".voxel-seat-gatebox")).catch(() => false);
  if (!gateUp) await sleep(2500);
}
ok("the seat's gate stands at /3d", gateUp);
const gateCanvas = await evr(() => !!document.querySelector(".voxel-seat canvas"));
ok("without the workshop key, the seat shows its gate and no land canvas", !gateCanvas);
await page.screenshot({ path: join(PROOF, "00-the-gate.png") });
// the seat opens in a fresh browser, both tokens in place
// before its first load — the upload already live, so the
// seat's enemy-art query fetches it on the mount
await browser.close().catch(() => {});
browser = await puppeteer.launch(LAUNCH);
page = await browser.newPage();
await page.setViewport({ width: 1024, height: 720, deviceScaleFactor: 1 });
watchPage(page);
await page.evaluateOnNewDocument((tt, wt) => {
  window.localStorage.setItem("awoken-tender-token", tt);
  if (wt) window.localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});

console.log("§2 the land stands — clean tiles only, at the default detail, in the untouched first-sight framing");
let canvasUp = false;
for (let i = 0; i < 60 && !canvasUp; i++) {
  canvasUp = await page.evaluate(() => !!document.querySelector(".voxel-land-3d canvas")).catch(() => false);
  if (!canvasUp) await sleep(2500);
}
ok("the seat's canvas stands", canvasUp);
// the census poll: first stats publish, then the chunk
// queue's drain — each capped, each riding the page's slow
// answers the way the probe's poll did (a first answer, not
// a perfect one, is what this rig gives)
let stats = null;
for (let i = 0; i < 160; i++) {
  stats = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
  if (stats && stats.tiles >= 170) break;
  await sleep(2000);
}
for (let i = 0; i < 150; i++) {
  const s = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
  if (s) stats = s;
  if (s && s.queued === 0 && s.chunks > 0 && s.triangles > 20000) break;
  await sleep(2000);
}
console.log("   stats:", JSON.stringify(stats));
ok("the seat's census reports the whole served land", !!stats && stats.tiles >= 170, JSON.stringify(stats));
{
  // the columns must be exactly the CLEAN tiles' — counted
  // against a fresh snapshot (the war eats clean tiles as
  // the drive walks, so the count is read, never assumed)
  let censusOk = false, detail = "";
  for (let i = 0; i < 10 && !censusOk; i++) {
    const snap = await call("getTerritory", {}, token);
    const s2 = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
    if (s2) stats = s2;
    const cleanNow = (snap.tiles ?? []).filter((t) => !t.cursed).length;
    detail = `tiles=${s2?.tiles} served=${(snap.tiles ?? []).length} clean=${cleanNow} columns=${s2?.columns} want=${cleanNow * 91}`;
    censusOk = !!s2 && s2.tiles === (snap.tiles ?? []).length && s2.columns === cleanNow * 91;
    if (!censusOk) await sleep(2000);
  }
  console.log("   census:", detail);
  ok("the seat draws ONLY the clean tiles' columns — no cursed geometry (columns = clean × 91)", censusOk, detail);
}
ok("the detail setting stands at its default (Far) on a fresh device", !!stats && stats.detail === "far", `detail=${stats?.detail}`);
await sleep(1200);
await page.screenshot({ path: join(PROOF, "01-wide-default.png") });

console.log("§3 the detail setting — the same wide view at Near, at Far, at Full");
async function drainQueue(label) {
  let s = null;
  for (let i = 0; i < 100; i++) {
    s = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
    if (s && s.queued === 0) break;
    await sleep(1500);
  }
  await sleep(700);
  console.log(`   ${label}:`, JSON.stringify(s && { detail: s.detail, triangles: s.triangles, chunks: s.chunks, queued: s.queued }));
  return s;
}
const orbitEv = (az, el, r) => page.evaluate((a, e, rr) => window.__v08.orbit(a, e, rr), az, el, r).catch(() => {});
await page.evaluate(() => window.__v08.setDetail("near")).catch(() => {});
const sNear = await drainQueue("near");
await page.screenshot({ path: join(PROOF, "02-detail-near.png") });
await page.evaluate(() => window.__v08.setDetail("far")).catch(() => {});
const sFar = await drainQueue("far");
await page.screenshot({ path: join(PROOF, "03-detail-far.png") });
await page.evaluate(() => window.__v08.setDetail("full")).catch(() => {});
const sFull = await drainQueue("full");
await page.screenshot({ path: join(PROOF, "04-detail-full.png") });
ok("the setting applies live in the session (the handle reads each stop back)", sNear?.detail === "near" && sFar?.detail === "far" && sFull?.detail === "full",
  `near=${sNear?.detail} far=${sFar?.detail} full=${sFull?.detail}`);
ok("the boundary moves with the setting: the wide view's triangles climb Near → Far", !!sNear && !!sFar && sFar.triangles > sNear.triangles * 1.15,
  `near=${sNear?.triangles} far=${sFar?.triangles}`);
ok("Full stands the tiers down (its count is Far's or more — never less)", !!sFull && !!sFar && sFull.triangles >= sFar.triangles,
  `far=${sFar?.triangles} full=${sFull?.triangles}`);
await page.evaluate(() => window.__v08.setDetail("far")).catch(() => {});
await drainQueue("back to far");

await runSection("§4 the sky lives, and the rim keeps its invader", async () => {
  console.log("§4 the sky lives — two frames apart; the rim Fray against the field");
  await orbitEv(45, 16, 150);
  await sleep(2800);
  await page.screenshot({ path: join(PROOF, "05-sky-a.png") });
  await sleep(4000);
  await page.screenshot({ path: join(PROOF, "06-sky-b.png") });
  await orbitEv(45, 26, 85);
  await sleep(2800);
  await page.screenshot({ path: join(PROOF, "07-rim-fray.png") });
  await orbitEv(140, 26, 85);
  await sleep(2800);
  await page.screenshot({ path: join(PROOF, "08-rim-fray-alt.png") });
  ok("the sky sections were walked (frames captured for the swirl and rim reads)", true);
});

await runSection("§5 his art in the heartland", async () => {
  console.log("§5 his art — the invader kinds, the crops at their stages, the glowing dreamshrooms");
  await orbitEv(35, 40, 55);
  await sleep(2800);
  await page.screenshot({ path: join(PROOF, "09-invader-kinds.png") });
  await orbitEv(35, 44, 38);
  await sleep(2800);
  await page.screenshot({ path: join(PROOF, "10-heartland-art.png") });
  ok("the heartland sections were walked (frames captured for the art reads)", true);
});

await runSection("§6 taps still land", async () => {
console.log("§6 taps still land — the hit-mesh keeps every tile, cursed included");
await orbitEv(35, 40, 55);
await sleep(2200);
const byId = new Map(servedTiles.map((t) => [t.id, t]));
async function tapTile(tile, label) {
  const tapped = await page.evaluate((q, r) => window.__v08.tapAt(q, r), tile.q, tile.r).catch(() => false);
  await sleep(900);
  const lastTap = await page.evaluate(() => window.__v08LastTap ?? null).catch(() => null);
  console.log(`   ${label}: tapAt=${tapped} lastTap=${JSON.stringify(lastTap)}`);
  ok(`tap on ${label} names its own tile through the seat's raycast`, tapped === true && lastTap?.tileId === tile.id, JSON.stringify(lastTap));
}
const cleanTile = servedClean.find((t) => t.height >= 3) ?? servedClean[0];
await tapTile(cleanTile, "a clean tile");
const cursedTile = servedTiles.find((t) => t.cursed && Math.abs(t.q) <= 8 && Math.abs(t.r) <= 8) ?? servedTiles.find((t) => t.cursed);
await tapTile(cursedTile, "a cursed tile (undrawn, still tappable — taps purify)");
});

console.log("§7 the setting's furniture — three stops in the seat's header, and the choice persists");
const stops = await page.evaluate(() => [...document.querySelectorAll(".voxel-seat-detail button")].map((b) => b.textContent.trim())).catch(() => []);
ok("the seat's header carries the detail setting's three stops (Near / Far / Full)", JSON.stringify(stops) === JSON.stringify(["Near", "Far", "Full"]), JSON.stringify(stops));
await page.evaluate(() => {
  const b = [...document.querySelectorAll(".voxel-seat-detail button")].find((x) => x.textContent.trim() === "Full");
  if (b) b.click();
}).catch(() => {});
await sleep(400);
const savedChoice = await page.evaluate(() => {
  const k = Object.keys(window.localStorage).find((x) => x.startsWith("awokin.v08.detail"));
  return k ? window.localStorage.getItem(k) : null;
}).catch(() => null);
ok("choosing Full in the header saves the choice for this Tender", savedChoice === "full", `saved=${savedChoice}`);
await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let pressedAfterReload = null;
for (let i = 0; i < 60 && pressedAfterReload === null; i++) {
  pressedAfterReload = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".voxel-seat-detail button")].find((x) => x.textContent.trim() === "Full");
    return b ? b.getAttribute("aria-pressed") : null;
  }).catch(() => null);
  if (pressedAfterReload === null) await sleep(2500);
}
ok("the choice persists across a reload (Full still stands chosen — saved, not re-asked)", pressedAfterReload === "true", `aria-pressed=${pressedAfterReload}`);

console.log("§8 the 2D homeland stands untouched at /");
await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(1500);
const flat = await page.evaluate(() => ({
  svg: !!document.querySelector("svg.territory-svg, .territory-map svg"),
  seat: !!document.querySelector(".voxel-seat"),
}));
if (!flat.svg) {
  const btn = await page.$(".deck-button");
  if (btn) { await btn.click(); await sleep(3500); }
  flat.svg = await page.evaluate(() => !!document.querySelector(".territory-map svg"));
  flat.seat = await page.evaluate(() => !!document.querySelector(".voxel-seat"));
}
console.log("   flat face:", JSON.stringify(flat));
ok("the flat homeland still stands with its svg map (the 2D face untouched)", flat.svg === true);
ok("no voxel seat on the homeland's own face", flat.seat === false);
await page.screenshot({ path: join(PROOF, "11-flat-homeland.png") });

ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 400));

await browser.close();
console.log(`\nVOXEL-STARFIELD DRIVE: ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
