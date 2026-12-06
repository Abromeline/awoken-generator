// drive-voxel-beacon — THE BEACON RESTORED IN THE v0.8 3D
// SEAT (Nigel, 2026-12-06: "the light the beacon button is
// missing along with light the beacon").
//
// The fault, as diagnosed from the code: the flat face's
// beacon switch stands in App's header (App.tsx), reading
// the patrol territory read's battle view and firing the
// standing setLighthouse act — and App returns the /3d seat
// BEFORE that header is ever built, so the seat never
// carried the switch. Territory itself set every snapshot's
// battle view down unread, and VoxelLand3D had no
// lighthouse input at all: its bastion forms glow from
// inside (emissive), but no real light in the scene's box
// ever stood for the lighthouse — the first seed's light,
// reckoned by the server on its tile (fighting while lit or
// held, faint while doused and present).
//
// Proves in a real browser, against the real server:
//   §S the seams in the sources: the switch standing in
//      VoxelSeat on the standing act with the flat labels;
//      Territory keeping the battle view and handing it up
//      (onBeaconBattle) and down (the lighthouseLit prop);
//      VoxelLand3D's dedicated beacon light in its box.
//   §1 the gate: no beacon switch on the seat's gate screen.
//   §2 the land stands: the switch appears once Territory's
//      first snapshot lands (the flat face's own condition —
//      a battle view standing), reading "Light the beacon";
//      the beacon's light in the world matches the server's
//      own reckoning for the first seed's tile, read back
//      from the API (faint while doused and present).
//   §3 one tap lights it through the real act: the server's
//      battle read flips, the label turns to "Douse the
//      beacon", and the beacon's real light in the 3D world
//      rises to fighting strength over the first seed —
//      the screenshot shows its light on the land.
//   §4 the state survives the seat's own sync: further
//      snapshots land through Territory's read loop (the
//      world frame counter advances) with no reload, and
//      switch and light still stand lit.
//   §5 one tap douses: the server flips back, the label and
//      the world's light fall back with it.
//   §6 the refusal in words: with the bank emptied, a tap
//      answers in the server's own refusal beside the
//      button, and nothing lights.
//   §7 the flat face is untouched: at /, App's own beacon
//      switch stands as it always has, and no voxel seat.
// Screenshots land in ~/workspace/voxel-beacon-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-voxel-beacon.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const SCRATCH = join(process.env.HOME, "workspace/drive-v08-scratch");
mkdirSync(SCRATCH, { recursive: true });
/* Two phases, one script (see the server-start note below):
   "seed" worlds the land, then hands over to "drive", which
   runs the browser sections against a standalone server. */
const PHASE = process.env.BEACON_PHASE ?? "seed";
process.env.DATA_DIR = process.env.BEACON_DATA_DIR ?? mkdtempSync(join(SCRATCH, "beacon-"));
process.env.PORT = "39817";
process.env.WORKSHOP_PASSWORD = "beacon-drive-workshop-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39817";
const PW = "voxel-beacon-drive-password";
const PROOF = join(process.env.HOME, "workspace/voxel-beacon-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

/* Why two phases: the server's SQLite file tolerates exactly
   one writing process (default journal, no busy timeout), so
   the seeding — which writes through this script's own DB
   handle — must share a process with the server (SQLite never
   locks against itself), while the browser sections need the
   server standalone (in-process, the seat's first canvas took
   upwards of twenty minutes to stand on this small rig;
   against a standalone server it stands in about four). So:
   seed in-process, then re-exec as "drive" with a child
   server holding the file alone. */
const { spawn, spawnSync } = await import("node:child_process");
const { openSync } = await import("node:fs");
let serverChild = null;
async function startServerChild() {
  /* Wait for the port to be free first (the seed phase's
     in-process server may still be closing): a server that
     meets EADDRINUSE dies at once and never retries. */
  for (let i = 0; i < 120; i++) {
    const up = await fetch(BASE + "/api/getTerritory", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
      .then((r) => r.status > 0).catch(() => false);
    if (!up) break;
    await sleep(1000);
  }
  const fd = openSync(join(process.env.DATA_DIR, "server.log"), "a");
  serverChild = spawn("node", ["server/dist/index.js"], { env: process.env, stdio: ["ignore", fd, fd] });
  for (let i = 0; i < 160; i++) {
    const up = await fetch(BASE + "/api/getTerritory", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
      .then((r) => r.status > 0).catch(() => false);
    if (up) return;
    await sleep(2500);
  }
  throw new Error("the standalone server never answered");
}
async function stopServerChild() {
  if (!serverChild) return;
  const child = serverChild;
  serverChild = null;
  child.kill("SIGKILL");
  await new Promise((r) => { child.once("exit", r); setTimeout(r, 5000); });
  for (let i = 0; i < 40; i++) {
    const up = await fetch(BASE + "/api/getTerritory", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
      .then((r) => r.status > 0).catch(() => false);
    if (!up) return;
    await sleep(500);
  }
}
if (PHASE === "seed") {
  await import("../server/dist/index.js");
  await sleep(2500);
} else {
  await startServerChild();
  process.on("exit", () => { try { serverChild?.kill("SIGKILL"); } catch { /* already gone */ } });
}

async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

/* ── §S THE SEAMS IN THE SOURCES ──────────────────────── */
console.log("§S the seams — the switch in the seat, the wire through Territory, the light in the land");
{
  const seat = readFileSync(join(process.cwd(), "client/src/VoxelSeat.tsx"), "utf8");
  const terr = readFileSync(join(process.cwd(), "client/src/Territory.tsx"), "utf8");
  const land = readFileSync(join(process.cwd(), "client/src/VoxelLand3D.tsx"), "utf8");
  const app = readFileSync(join(process.cwd(), "client/src/App.tsx"), "utf8");
  ok("§S VoxelSeat carries the beacon switch on the standing act, wearing the flat face's classes and labels",
    seat.includes("beacon-switch") && seat.includes("api.setLighthouse") && seat.includes("Light the beacon") && seat.includes("Douse the beacon") && seat.includes("beacon-switch-note"));
  ok("§S Territory keeps each snapshot's battle view and hands it up (onBeaconBattle) and down to the voxel land (lighthouseLit)",
    terr.includes("onBeaconBattle") && terr.includes("setBeaconBattle(refreshed.battle") && terr.includes("lighthouseLit={beaconBattle?.lighthouseLit"));
  ok("§S VoxelLand3D stands a dedicated beacon PointLight in its light box, set from the first seed's served reckoning",
    land.includes("beaconLight") && land.includes("new THREE.PointLight(0xcfffd4") && land.includes('s.state === "first"'));
  ok("§S App's own flat-face switch stands exactly as it stood (the seat's is a second stand of the same switch, not a move)",
    app.includes("beacon-switch") && app.includes("toggleBeaconLight"));
}

let token = null;
let ownerKey = null;
let tenderCode = null;
if (PHASE === "seed") {
const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up, as the other drives do */ }
const now = Date.now();

/* ══ THE WORLD: a Tender, a land, a first seed ═════════ */
const claim = await call("claimTender", { password: PW, tenderName: "Voxel Beacon Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
ownerKey = `tender:${tenderId}`;
token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100, protection_bank_ms = 1800000, shadow_matter = 10, lighthouse_lit = 0, wave_intensity = 3").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);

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
const tileAt = (q, r) => tileIdAt.get(`${q},${r}`);
// THE FIRST SEED — the lighthouse itself (server law: the
// first seed's light is the beacon switch's), grown to the
// Beacon stage (level 3) on the land's heart tile.
const insSeed = db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at) VALUES (?, ?, ?, ?, ?)");
insSeed.run(ownerKey, tileAt(0, 0), 3, "first", now);
const saplingTile = landTiles.find((t) => t.d === 1 && !(t.q === 0 && t.r === 0));
insSeed.run(ownerKey, tileAt(saplingTile.q, saplingTile.r), 2, "held", now);
const beaconTile = landTiles.find((t) => t.d === 2 && !(t.q === saplingTile.q && t.r === saplingTile.r));
insSeed.run(ownerKey, tileAt(beaconTile.q, beaconTile.r), 3, "held", now);

const snapshot0 = await call("getTerritory", {}, token);
const firstTile0 = (snapshot0.tiles ?? []).find((t) => t.id === tileAt(0, 0));
console.log(`   seeded land: ${(snapshot0.tiles ?? []).length} tiles served; the first seed's tile light level = ${firstTile0?.light}; battle = ${JSON.stringify(snapshot0.battle)}`);
ok("the world stands as seeded — banked 30 min, unlit by the Tender's hand, the first seed standing",
  !!snapshot0.battle && snapshot0.battle.lighthouseLit === false && snapshot0.battle.protectionBankMs >= 1790000 && !!firstTile0,
  JSON.stringify(snapshot0.battle));
db.close();
console.log("   seed phase done — handing over to the drive phase (standalone server)");
/* The seed parent must EXIT, not wait: its in-process server
   holds the port and the DB file, and a spawnSync wait would
   freeze that server's event loop while the drive phase polls
   it — a deadlock. Detach the drive phase and let go. */
const handed = spawn("node", ["scripts/drive-voxel-beacon.mjs"], {
  env: { ...process.env, BEACON_PHASE: "drive", BEACON_DATA_DIR: process.env.DATA_DIR },
  stdio: "inherit",
  detached: true,
});
handed.unref();
process.exit(0);
} else {
  const login = await call("loginTender", { identity: "Voxel Beacon Tender", password: PW });
  token = login.token;
  tenderCode = login.tender?.code ?? null;
  const snapshot0 = await call("getTerritory", {}, token);
  const firstTile0 = (snapshot0.tiles ?? []).find((t) => t.q === 0 && t.r === 0);
  console.log(`   seeded land: ${(snapshot0.tiles ?? []).length} tiles served; the first seed's tile light level = ${firstTile0?.light}; battle = ${JSON.stringify(snapshot0.battle)}`);
  ok("the world stands as seeded — banked 30 min, unlit by the Tender's hand, the first seed standing",
    !!snapshot0.battle && snapshot0.battle.lighthouseLit === false && snapshot0.battle.protectionBankMs >= 1790000 && !!firstTile0,
    JSON.stringify(snapshot0.battle));
}

// The beacon light the WORLD should show, by the server's
// own reckoning, read back from the API at each step: the
// switch lit, or the first seed's tile serving fighting
// light (held), is fighting (300); a faint served level is
// the faint glow (70); dark serves nothing (null).
async function expectedBeacon() {
  const snap = await call("getTerritory", {}, token);
  const ft = (snap.tiles ?? []).find((t) => t.q === 0 && t.r === 0);
  const lvl = ft?.light ?? 0;
  if (snap.battle?.lighthouseLit || lvl >= 2) return { intensity: 300, battle: snap.battle, lvl };
  if (lvl >= 1) return { intensity: 70, battle: snap.battle, lvl };
  return { intensity: 0, battle: snap.battle, lvl };
}

/* ══ THE BROWSER ═══════════════════════════════════════ */
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 900000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
page.setDefaultTimeout(300000);
await page.setViewport({ width: 1180, height: 820, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 240)); });
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 240)); });
await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);

const switchText = () => page.evaluate(() => document.querySelector(".beacon-switch")?.textContent?.trim() ?? null);
/* Screenshots are best-effort proof pictures: capturing a
   SwiftShader WebGL canvas can crash the capture (and once,
   in run19, the target with it) — a lost picture must not
   take the drive's remaining sections down with it. */
async function snap(path) {
  for (let i = 0; i < 3; i++) {
    try { await page.screenshot({ path }); return true; }
    catch (err) { console.log(`   (screenshot ${path.split("/").pop()} attempt ${i + 1} failed: ${String(err).slice(0, 90)})`); await sleep(3000); }
  }
  return false;
}
async function waitCurtainGone() {
  for (let i = 0; i < 300; i++) {
    const gone = await page.evaluate(() => !document.querySelector(".terrain-curtain")).catch(() => false);
    if (gone) return true;
    await sleep(2000);
  }
  return false;
}
/* Live stats are read through the land's own handle
   (window.__v08.stats(), answered on demand) rather than the
   published snapshot (window.__v08Stats, refreshed only every
   30th frame — on this rig a frame can take many seconds while
   the chunk queue builds, so the snapshot can lag minutes
   behind the world it describes). */
const liveStats = () => page.evaluate(() => window.__v08?.stats?.() ?? window.__v08Stats ?? null).catch(() => null);
const beaconStats = () => page.evaluate(() => window.__v08?.stats?.()?.beaconLight ?? window.__v08Stats?.beaconLight ?? null).catch(() => null);
async function waitBeaconIntensity(want, timeoutMs = 300000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    last = await beaconStats();
    if (want === 0 ? last === null : !!last && last.intensity === want) return last;
    await sleep(1500);
  }
  return last;
}

console.log("§1 the gate — no beacon switch behind the workshop door");
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 180000 });
let gateUp = false;
for (let i = 0; i < 240 && !gateUp; i++) {
  gateUp = await page.evaluate(() => !!document.querySelector(".voxel-seat-gatebox")).catch(() => false);
  if (!gateUp) await sleep(5000);
}
if (!gateUp) throw new Error("the seat's gate never stood within the poll budget");
const gateSwitch = await page.evaluate(() => !!document.querySelector(".beacon-switch"));
ok("on the gate screen there is no beacon switch (the seat's land, and its switch, stand behind the key)", gateSwitch === false);
await page.type(".voxel-seat-gatebox input", process.env.WORKSHOP_PASSWORD);
await page.click(".voxel-seat-gatebox button");

console.log("§2 the land stands — the switch with the first snapshot, the light at the server's reckoning");
let canvasUp = false;
for (let i = 0; i < 300 && !canvasUp; i++) {
  canvasUp = await page.evaluate(() => !!document.querySelector(".voxel-land-3d canvas")).catch(() => false);
  if (i % 20 === 19) console.log(`   …canvas poll ${i + 1}, up=${canvasUp}`);
  if (!canvasUp) await sleep(2500);
}
ok("the seat's canvas stands", canvasUp);
let stats = null;
for (let i = 0; i < 400; i++) {
  stats = await liveStats();
  if (stats && stats.tiles >= 340 && stats.triangles > 40000) break;
  if (i % 40 === 39) console.log(`   …stats poll ${i + 1}: ${JSON.stringify(stats)}`);
  await sleep(500);
}
console.log("   stats:", JSON.stringify(stats));
ok("the seat's census reports the whole served land", !!stats && stats.tiles >= 340, JSON.stringify(stats));
let swText = null;
for (let i = 0; i < 80 && !swText; i++) {
  swText = await switchText();
  if (!swText) await sleep(1500);
}
ok("the beacon switch stands in the seat once the first snapshot lands, reading: Light the beacon",
  !!swText && swText.includes("Light the beacon"), String(swText));
const exp2 = await expectedBeacon();
const bl2 = await waitBeaconIntensity(exp2.intensity);
console.log(`   expected from the server's reckoning: ${JSON.stringify(exp2)} — the world's beacon light: ${JSON.stringify(bl2)}`);
ok("the beacon's light stands in the 3D world at the server's reckoning (faint while doused and present — the glow on the seat of the light)",
  exp2.intensity === 0 ? bl2 === null : !!bl2 && bl2.intensity === exp2.intensity,
  `expected=${exp2.intensity} got=${JSON.stringify(bl2)}`);
ok("the beacon light stands over the first seed's seat (the land's heart, within a tile of (0,0))",
  exp2.intensity === 0 || (!!bl2 && Math.abs(bl2.x) <= 12 && Math.abs(bl2.y) <= 12 && bl2.z > 3),
  JSON.stringify(bl2));
await page.evaluate(() => window.__v08.orbit(35, 38, 48));
await waitCurtainGone();
await sleep(2500);
await snap(join(PROOF, "01-seat-unlit.png"));

console.log("§3 one tap lights it — through the real act, in the switch and in the world");
await page.click(".beacon-switch");
let litText = null;
for (let i = 0; i < 40 && !litText; i++) {
  const t = await switchText();
  if (t && t.includes("Douse the beacon")) litText = t;
  if (!litText) await sleep(1000);
}
ok("the switch turns to: Douse the beacon", !!litText, String(litText));
const battle3 = (await call("getTerritory", {}, token)).battle;
ok("the server's own read flips — lit, the bank behind it, intensity reset to 1 under the light",
  !!battle3 && battle3.lighthouseLit === true && battle3.waveIntensity === 1, JSON.stringify(battle3));
const bl3 = await waitBeaconIntensity(300);
ok("the beacon's real light in the 3D world rises to fighting strength (300) over the first seed",
  !!bl3 && bl3.intensity === 300, JSON.stringify(bl3));
await waitCurtainGone();
await sleep(1500);
await snap(join(PROOF, "02-seat-lit.png"));

console.log("§4 the seat's own sync carries it — snapshots land, no reload, still lit");
const frameA = await page.evaluate(() => window.__awokenWorldFrame?.id ?? 0);
let frameB = frameA;
for (let i = 0; i < 60 && frameB < frameA + 2; i++) {
  await sleep(1500);
  frameB = await page.evaluate(() => window.__awokenWorldFrame?.id ?? 0).catch(() => frameB);
}
console.log(`   world frame ${frameA} -> ${frameB}`);
ok("Territory's read loop landed further whole snapshots in this same seat (no reload)", frameB >= frameA + 2, `${frameA}->${frameB}`);
const swText4 = await switchText();
const bl4 = await beaconStats();
ok("after the sync, the switch still reads Douse and the beacon's light still stands at fighting strength",
  !!swText4 && swText4.includes("Douse the beacon") && !!bl4 && bl4.intensity === 300,
  JSON.stringify({ swText4, bl4 }));

console.log("§5 one tap douses — switch, server and world fall back together");
await page.click(".beacon-switch");
let unlitText = null;
for (let i = 0; i < 40 && !unlitText; i++) {
  const t = await switchText();
  if (t && t.includes("Light the beacon")) unlitText = t;
  if (!unlitText) await sleep(1000);
}
const battle5 = (await call("getTerritory", {}, token)).battle;
ok("the switch reads Light the beacon again and the server's read flips back",
  !!unlitText && !!battle5 && battle5.lighthouseLit === false, JSON.stringify(battle5));
const exp5 = await expectedBeacon();
const bl5 = await waitBeaconIntensity(exp5.intensity);
ok("the world's beacon light falls back to the doused reckoning (the faint glow, or dark)",
  exp5.intensity === 0 ? bl5 === null : !!bl5 && bl5.intensity === exp5.intensity,
  `expected=${exp5.intensity} got=${JSON.stringify(bl5)}`);
await waitCurtainGone();
await snap(join(PROOF, "03-seat-doused.png"));

console.log("§6 the bank emptied — the refusal in the server's own words");
/* The bank is emptied in the file while the standalone server
   is stopped (one writing process only, per the phase note).
   The seat is then re-entered fresh — the Tender's sign-in
   rides in this browser's keeping, the workshop key is
   re-entered if the restarted server asks for it — and the
   tap is made on the standing seat, as a Tender's would be. */
await stopServerChild();
{
  const db6 = new Database(join(process.env.DATA_DIR, "app.db"));
  const tenderRow = db6.prepare("SELECT id FROM tenders WHERE code = ?").get(tenderCode);
  db6.prepare("UPDATE tender_progress SET protection_bank_ms = 0 WHERE owner_key = ?").run(`tender:${tenderRow.id}`);
  db6.close();
}
await startServerChild();
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 180000 });
let gate6 = false;
for (let i = 0; i < 120 && !gate6; i++) {
  gate6 = await page.evaluate(() => !!document.querySelector(".voxel-seat-gatebox")).catch(() => false);
  if (!gate6) await sleep(2000);
}
if (gate6) {
  await page.type(".voxel-seat-gatebox input", process.env.WORKSHOP_PASSWORD);
  await page.click(".voxel-seat-gatebox button");
}
let sw6 = null;
for (let i = 0; i < 150 && !sw6; i++) {
  sw6 = await switchText().catch(() => null);
  if (!sw6) await sleep(2000);
}
await waitCurtainGone();
await page.click(".beacon-switch");
let note6 = null;
for (let i = 0; i < 60 && !note6; i++) {
  note6 = await page.evaluate(() => document.querySelector(".beacon-switch-note")?.textContent?.trim() ?? null);
  if (!note6) await sleep(1500);
}
const battle6 = (await call("getTerritory", {}, token)).battle;
ok("the refusal stands beside the button in the server's own words, and nothing lit",
  !!note6 && note6.includes("stands dark for want of banked protection") && !!battle6 && battle6.lighthouseLit === false,
  JSON.stringify({ note6, battle6 }));

console.log("§7 the flat face stands untouched at /");
await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 180000 });
let flatSwitch = null;
for (let i = 0; i < 40 && !flatSwitch; i++) {
  flatSwitch = await page.evaluate(() => document.querySelector(".beacon-switch")?.textContent?.trim() ?? null).catch(() => null);
  if (!flatSwitch) await sleep(1500);
}
const flatSeat = await page.evaluate(() => !!document.querySelector(".voxel-seat"));
ok("App's own beacon switch stands on the flat face as it always has (reading Light the beacon, the light doused)",
  !!flatSwitch && flatSwitch.includes("Light the beacon"), String(flatSwitch));
ok("no voxel seat on the homeland's own face", flatSeat === false);

ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 400));

await browser.close();
await stopServerChild();
console.log(`\nVOXEL-BEACON DRIVE: ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
