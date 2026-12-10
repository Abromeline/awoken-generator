// drive-curtain-watchdog — THE CURTAIN'S WATCHDOG, FLAT FACE
// (the curtain fix, 2026-12-06). The flat face's faces step is
// withheld forever: the stage-art read (getTerrainArt) is hung
// at interception and never answered, so terrainArtPending
// never clears and facesReady can never fire — the exact
// stall Nigel hit in the 3D seat, reproduced on the flat
// face. The map itself stands behind the curtain the whole
// time (it paints on the bundled art). The watchdog must
// lift the curtain: after the signals have had their chance
// (the twenty-second bound past the data's landing), the
// covered view's own standing judges the load.
// §W3 then walks the 3D seat's ordinary road on the same
// small land — nothing withheld — and watches the curtain
// cross on the seat's own signals and lift.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-curtain-watchdog.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-terrain-loading-"));
process.env.PORT = "39982";
process.env.WORKSHOP_PASSWORD = "curtain-watchdog-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39982";
const PW = "terrain-loading-drive-password";
const PROOF = join(process.env.HOME, "workspace/voxel-v08-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
await sleep(2500);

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

const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up, as the other drives do */ }
const now = Date.now();

/* ══ THE WORLD: a fresh Tender with a small deck ═══════ */
const claim = await call("claimTender", { password: PW, tenderName: "Terrain Loading Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);

function seedAwokin(name, partPower = 2) {
  const nowT = Date.now();
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, 'root', ?, 'image/png', ?)").run(`${name} ${cat}`, cat, partPower, partPower, `terrainloading/${name}-${cat}.png`, nowT).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: partPower, toughness: partPower, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)").run(name, name, `terrainloading/${name}.png`, JSON.stringify(parts), "Terrain Loading Tender", ownerKey, nowT).lastInsertRowid);
}
const firstAwokinId = seedAwokin("First of the Drive", 1);
seedAwokin("Second of the Drive", 1);
await call("getTerritory", {}, token);


/* ══ OPEN THE FACE, WITH THE FACES SIGNAL WITHHELD FOREVER ══ */
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 950, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 200)); });

let artRequests = 0;
let artAnswered = 0;
await page.setRequestInterception(true);
page.on("request", (req) => {
  const url = req.url();
  if (url.includes("/api/getTerrainArt")) {
    artRequests++;
    // WITHHELD FOREVER: never continued, never aborted. The
    // stage-art read stays pending for the whole run, so the
    // curtain's faces step can never land by its own signals.
    return;
  }
  if (url.includes("/api/getTerritory")) {
    setTimeout(() => { req.continue().catch(() => {}); }, 2000);
    return;
  }
  req.continue().catch(() => {});
});
page.on("response", (res) => { if (res.url().includes("/api/getTerrainArt")) artAnswered++; });

await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await page.waitForSelector(".deck-button", { timeout: 30000 });
await sleep(800);

const probe = () => page.evaluate(() => {
  const c = document.querySelector(".terrain-curtain");
  const wrap = document.querySelector(".terrain-curtain-barwrap");
  const fill = document.querySelector(".terrain-curtain-fill");
  const wr = wrap?.getBoundingClientRect();
  const svg = document.querySelector(".territory-view svg");
  return {
    curtain: !!c,
    lifting: !!c?.classList.contains("lifting"),
    fillFrac: wr && fill ? fill.getBoundingClientRect().width / wr.width : null,
    svgGroups: svg ? svg.getElementsByTagName("g").length : 0,
    frame: (window).__awokenWorldFrame ?? null,
  };
}).catch(() => null);

console.log("§W1 the curtain stands on entry, with the faces signal withheld");
const entryAt = Date.now();
await page.click(".deck-button");
await page.waitForSelector(".terrain-curtain", { timeout: 15000 });
ok("the curtain stands on entry to the terrain map", true);

console.log("§W2 the bar pins at the data's share while the map stands behind it — then the watchdog lifts");
const samples = [];
let frameFirstStoodAt = 0;
let liftedAt = 0;
for (let i = 0; i < 150; i++) {
  const p = await probe();
  if (p) {
    samples.push({ at: Date.now() - entryAt, ...p });
    if (!frameFirstStoodAt && (p.frame?.tiles ?? 0) > 0) frameFirstStoodAt = Date.now() - entryAt;
    if (!p.curtain && frameFirstStoodAt) { liftedAt = Date.now() - entryAt; break; }
  }
  await sleep(1000);
}
for (const s of samples.filter((_, i) => i % 4 === 0)) console.log(`   t=${(s.at / 1000).toFixed(0)}s curtain=${s.curtain} lifting=${s.lifting} fill=${s.fillFrac?.toFixed(2)} frameTiles=${s.frame?.tiles ?? 0} svgG=${s.svgGroups}`);
const pinned = samples.filter((s) => s.curtain && !s.lifting && s.fillFrac !== null && s.fillFrac >= 0.4 && s.fillFrac <= 0.62 && (s.frame?.tiles ?? 0) > 0);
console.log(`   pinned samples: ${pinned.length}; frame first stood at ${(frameFirstStoodAt / 1000).toFixed(1)}s; lifted at ${(liftedAt / 1000).toFixed(1)}s; art requests=${artRequests} answered=${artAnswered}`);
ok("the stage-art read was made and NEVER answered (the faces signal withheld for the whole run)", artRequests >= 1 && artAnswered === 0, `requests=${artRequests} answered=${artAnswered}`);
ok("the bar sat pinned at the data's share (the stall, reproduced) while the map stood behind the curtain", pinned.length >= 5, `pinned=${pinned.length}`);
ok("the curtain LIFTED although the faces signal never fired", liftedAt > 0);
ok("the lift waited for the watchdog's bound — the signals were given their chance first (lift ≥15s after the frame stood)", liftedAt > 0 && frameFirstStoodAt > 0 && liftedAt - frameFirstStoodAt >= 15000, `frameAt=${frameFirstStoodAt} liftAt=${liftedAt}`);
const after = await probe();
console.log("   after the lift:", JSON.stringify(after));
ok("the revealed map is standing (the world frame's census carries the land's tiles)", !!after && !after.curtain && (after.frame?.tiles ?? 0) > 0, `tiles=${after?.frame?.tiles}`);
await page.screenshot({ path: join(PROOF, "curtain-watchdog-flat-revealed.png") });
ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 300));

await browser.close();

/* ══ §W3 THE SEAT'S ORDINARY ROAD (nothing withheld) ══════
   The same small land, the 3D seat, no interception at all:
   the curtain must cross on the seat's own signals — data,
   the land's standing, the first painted frame — and lift.
   On this rig the seat's frame rate collapses once the land
   stands (SwiftShader; measured ~0.2fps), so every frame-
   paced step crawls: the watch is patient, and what it
   proves is the crossing's ORDER and COMPLETION, not its
   speed. On a real GPU each step is a frame's work. */
console.log("§W3 the seat unobstructed — the curtain crosses on the seat's own signals and lifts");
const browser3 = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page3 = await browser3.newPage();
await page3.setViewport({ width: 1400, height: 950, deviceScaleFactor: 1 });
const page3Errors = [];
page3.on("pageerror", (e) => { page3Errors.push(String(e)); console.log("[seat pageerror]", String(e).slice(0, 200)); });
await page3.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
await page3.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 60000 });
let gate3 = false;
for (let i = 0; i < 24 && !gate3; i++) {
  gate3 = await page3.evaluate(() => !!document.querySelector(".voxel-seat-gatebox input")).catch(() => false);
  if (!gate3) await sleep(2500);
}
ok("§W3 the seat's gate stood", gate3);
await page3.type(".voxel-seat-gatebox input", "curtain-watchdog-password");
await page3.click(".voxel-seat-gatebox button");
let sawCurtain3 = false, maxFill3 = 0, lifted3 = false, canvas3 = false;
for (let i = 0; i < 90; i++) {
  const st = await page3.evaluate(() => {
    const w = document.querySelector(".terrain-curtain-barwrap");
    const f = document.querySelector(".terrain-curtain-fill");
    return {
      curtain: !!document.querySelector(".terrain-curtain"),
      fill: w && f ? f.getBoundingClientRect().width / w.getBoundingClientRect().width : null,
      canvas: !!document.querySelector(".voxel-land-3d canvas"),
    };
  }).catch(() => null);
  if (st) {
    if (st.curtain) sawCurtain3 = true;
    if (st.fill !== null) maxFill3 = Math.max(maxFill3, st.fill);
    canvas3 = canvas3 || st.canvas;
    if (sawCurtain3 && !st.curtain && st.canvas) { lifted3 = true; break; }
  }
  await sleep(2000);
}
ok("§W3 the curtain stood over the seat's load", sawCurtain3);
ok("§W3 the meteor completed its crossing on the seat's own signals (fill reached 1.0, nothing withheld)", maxFill3 >= 0.99, `maxFill=${maxFill3}`);
ok("§W3 the curtain LIFTED and the land stands revealed", lifted3 && canvas3);
ok("§W3 no page errors on the seat page", page3Errors.length === 0, page3Errors.join(" | ").slice(0, 200));
await page3.screenshot({ path: join(PROOF, "curtain-watchdog-seat-revealed.png") }).catch(() => {});
await browser3.close();

console.log(`\nCURTAIN-WATCHDOG DRIVE: ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
