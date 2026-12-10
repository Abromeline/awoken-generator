// drive-voxel-crown — THE CROWN PORT (Nigel, commissioned
// 2026-12-06: "Commission both — crown port first, then the
// border patch completion"). The shipped crown dotted loose
// beads along each limb's heading — radii 0.13–0.32 at
// 0.673-unit steps, touching needs r ≥ 0.337, so no bead
// could ever meet the next (the downgrade ledger, item 1).
// The port carries the bastion study's construction whole
// into the seat: arcs of tapered hex segments sharing
// endpoints, children sprouted on the parent's arc, bud →
// twig → branch by the element's own age.
//
// Proves, in a real browser against the real server, on a
// land seeded the shape of Nigel's own:
//   §1 one bastion walked through four growth steps (the
//      study's growth-sequence pattern): the SAME seed at
//      G = 21 / 52.5 / 105 / 168, its census read from the
//      seat's own window hook at each step — elements and
//      pieces growing, never a different tree.
//   §2 persistence: after a fresh reload at the final step,
//      the same seed at the same growth reads the SAME
//      census hash and piece count — the schedule is a pure
//      function of (seed, growth).
//   §3 uniqueness: a second bastion at the same gathered
//      meter under a different seed reads a DIFFERENT hash.
//   §4 the pictures: a close framing at every step (where
//      connectivity is judged), and at maturity an island
//      framing for the crown's span against its shaft.
// The growth steps are dealt through the seed's own served
// record (level + fed_energy — the meter the crown reads,
// via bastionGathered): gathered 60 → 150 → 300 → 480,
// events 6 → 15 → 30 → 48, G = (events + creep) × 3.5.
// Screenshots land in ~/workspace/voxel-crown-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-voxel-crown.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const SCRATCH = join(process.env.HOME, "workspace/drive-crown-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39997";
process.env.WORKSHOP_PASSWORD = "crown-drive-workshop-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39997";
const PW = "crown-drive-password";
const PROOF = join(process.env.HOME, "workspace/voxel-crown-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function shot(path) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try { await page.screenshot({ path, timeout: 90000 }); return true; }
    catch (e) { console.log(`   screenshot attempt ${attempt} died:`, String(e).slice(0, 120)); await sleep(5000); }
  }
  return false;
}

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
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

const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up, as the other drives do */ }
const now = Date.now();

const claim = await call("claimTender", { password: PW, tenderName: "Crown Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);

const hash2 = (a, b) => { let h = 2166136261; for (const n of [a, b]) { h ^= n & 0xffff; h = Math.imul(h, 16777619); h ^= (n >> 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ELEMENTS = ["root", "stone", "tide", "sky", "fire", "neutral"];
const spiral = [];
for (let q = -15; q <= 15; q++) for (let r = -15; r <= 15; r++) if (hexDist(q, r) <= 15) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
// THE LEAN LAND (named plainly): the crown pictures need
// one bastion framed close on a standing land, not the full
// 375-tile sea the v08 drive carries — a 61-tile spiral
// with a 37-tile clean heart builds in a fraction of the
// seat's load time on this rig (whose thread saturates
// under the full game, as the v08 header records), and the
// crown census is land-independent: the same bastion on
// any land reads the same crown
const landTiles = spiral.filter((t) => t.d <= 4);
const cleanSet = new Set();
for (const t of landTiles) if (t.d <= 3) cleanSet.add(`${t.q},${t.r}`);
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

/* the two bastions of the proof: the HERO at the land's
   centre tile, walked through the growth steps by its own
   served record; and a SECOND bastion at full meter from
   the start, under its own seed, for the uniqueness read */
const insSeed = db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at, fed_energy) VALUES (?, ?, ?, 'held', ?, ?)");
const heroSeedId = Number(insSeed.run(ownerKey, tileAt(0, 0), 3, now, 0).lastInsertRowid);
const secondTile = landTiles.find((t) => t.d === 2 && !(t.q === 0 && t.r === 0)) ?? landTiles[10];
const secondSeedId = Number(insSeed.run(ownerKey, tileAt(secondTile.q, secondTile.r), 4, now, 390).lastInsertRowid);
const heroKey = `bastion-${tileAt(0, 0)}`;
const secondKey = `bastion-${tileAt(secondTile.q, secondTile.r)}`;
console.log(`   hero seed ${heroSeedId} on tile ${tileAt(0, 0)} (${heroKey}); second seed ${secondSeedId} on tile ${tileAt(secondTile.q, secondTile.r)} (${secondKey})`);

const snapshot = await call("getTerritory", {}, token);
console.log(`   seeded land serves ${(snapshot.tiles ?? []).length} tiles`);

/* ══ THE BROWSER ═══════════════════════════════════════ */
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 60000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const pageErrors = [];
async function wirePage(p) {
  await p.setViewport({ width: 640, height: 450, deviceScaleFactor: 1 });
  p.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 240)); });
  p.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 240)); });
  await p.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
  return p;
}
let page = await wirePage(await browser.newPage());

/* every page call rides a race: on this rig a renderer
   under contention can leave a CDP call unanswered for
   minutes, and no single call is allowed to hang the drive */
async function ev(fn, arg, timeoutMs = 45000) {
  return Promise.race([
    page.evaluate(fn, arg).catch(() => null),
    sleep(timeoutMs).then(() => null),
  ]);
}

async function openSeat() {
  // this rig's thread saturates under the full game (the
  // v08 drive's header names it) and sibling drives share
  // the machine — a navigation can die of the contention,
  // so the road in is retried, and the wait is a poll, not
  // a lifecycle promise
  let navigated = false;
  for (let attempt = 1; attempt <= 3 && !navigated; attempt++) {
    try {
      if (page.isClosed()) page = await wirePage(await browser.newPage());
      await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 90000 });
      navigated = true;
    } catch (e) {
      console.log(`   openSeat navigation attempt ${attempt} died:`, String(e).slice(0, 140));
      await sleep(4000);
    }
  }
  if (!navigated) return false;
  // the gate, if it stands, is answered with the workshop
  // key — set and submitted from inside the page in ONE
  // call (a saturated renderer answers one call far sooner
  // than a typed string of key dispatches). The answer is
  // VERIFIED, never assumed: the loop keeps reading the
  // page's state, and while the gate still stands the
  // answer is given again — a synthetic value-set can miss
  // if it lands before the page's handlers attach, and
  // from outside that failure reads exactly like a slow
  // page (a full run was lost to it)
  let canvasUp = false;
  for (let i = 0; i < 240 && !canvasUp; i++) {
    const state = await ev(() => ({
      gate: !!document.querySelector(".voxel-seat-gatebox input"),
      canvas: !!document.querySelector(".voxel-land-3d canvas"),
    }));
    if (state?.canvas) { canvasUp = true; break; }
    if (state?.gate) {
      console.log(`   openSeat: the gate stands — answering it (round ${i + 1})`);
      await ev((pw) => {
        const input = document.querySelector(".voxel-seat-gatebox input");
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
        setter?.call(input, pw);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        document.querySelector(".voxel-seat-gatebox button")?.click();
        return true;
      }, process.env.WORKSHOP_PASSWORD);
    }
    if (i % 24 === 23) console.log(`   openSeat: canvas not up yet (${i + 1} polls)`);
    await sleep(2500);
  }
  console.log(`   openSeat: canvas ${canvasUp ? "stands" : "NEVER STOOD"}`);
  return canvasUp;
}

async function orbitClose() {
  for (let i = 0; i < 40; i++) {
    const landed = await ev(() => { window.__v08.orbit(35, 32, 21); return true; });
    if (landed) { console.log(`   orbitClose: the camera is close (attempt ${i + 1})`); return true; }
    await sleep(1000);
  }
  console.log("   orbitClose: the camera never answered");
  return false;
}

async function waitCrown(key, growth, tries = 360) {
  let c = null;
  for (let i = 0; i < tries; i++) {
    c = await ev((k) => (window.__v08Crowns ?? {})[k] ?? null, key);
    if (c && Math.abs(c.growth - growth) < 0.01) return c;
    if (i % 60 === 59) console.log(`   waitCrown: ${key} at G=${growth} not read yet (${i + 1} polls, last=${JSON.stringify(c)})`);
    await sleep(500);
  }
  return c;
}

const setHero = (level, fed) => db.prepare("UPDATE star_seeds SET level = ?, fed_energy = ? WHERE id = ?").run(level, fed, heroSeedId);

console.log("§1 one bastion, four growth steps — the growth sequence");
ok("the seat's canvas stands", await openSeat());
const steps = [
  { label: "A", level: 3, fed: 0, gathered: 60, growth: 21, shot: "01-crown-stepA-G21-close.png" },
  { label: "B", level: 4, fed: 60, gathered: 150, growth: 52.5, shot: "02-crown-stepB-G52-close.png" },
  { label: "C", level: 4, fed: 210, gathered: 300, growth: 105, shot: "03-crown-stepC-G105-close.png" },
  { label: "D", level: 4, fed: 390, gathered: 480, growth: 168, shot: "04-crown-stepD-G168-close.png" },
];
const censuses = [];
for (const s of steps) {
  setHero(s.level, s.fed);
  if (s.label !== "A") { await openSeat(); }
  await orbitClose();
  const c = await waitCrown(heroKey, s.growth);
  console.log(`   step ${s.label}:`, JSON.stringify(c));
  ok(`step ${s.label}: the hero crown stands at G=${s.growth} off gathered ${s.gathered}`, !!c && Math.abs(c.growth - s.growth) < 0.01 && c.gathered === s.gathered, JSON.stringify(c));
  censuses.push(c);
  await ev(() => window.__v08.orbit(35, 32, 21));
  await sleep(3000);
  await shot(join(PROOF, s.shot));
}
const [cA, cB, cC, cD] = censuses;
ok("the crown only grows: elements strictly increase across the steps", !!cA && !!cB && !!cC && !!cD && cA.elements < cB.elements && cB.elements < cC.elements && cC.elements < cD.elements,
  JSON.stringify(censuses.map((c) => c?.elements)));
ok("a mature crown carries hundreds of pieces (the study's scale, not the beads' dozens)", !!cD && cD.pieces >= 400, `pieces=${cD?.pieces}`);
ok("a mature crown's span stands against its shaft (span ≥ the 10-unit shaft height; the study's oak reads ≈1.67×)", !!cD && cD.span >= 10, `span=${cD?.span} reach=${cD?.reach}`);
console.log(`   mature crown census: pieces=${cD?.pieces} tris=${cD?.tris} elements=${cD?.elements}/${cD?.scheduled} buds=${cD?.buds} twigs=${cD?.twigs} branches=${cD?.branches} span=${cD?.span}`);
// maturity, framed wider and as an island
await ev(() => window.__v08.orbit(35, 30, 30));
await sleep(2800);
await shot(join(PROOF, "05-crown-stepD-G168-wide.png"));
await ev(() => window.__v08.orbit(35, 42, 58));
await sleep(2800);
await shot(join(PROOF, "06-crown-stepD-island.png"));

console.log("§2 persistence — the same seed at the same growth, on a fresh load");
await openSeat();
const cD2 = await waitCrown(heroKey, 168);
console.log("   reloaded:", JSON.stringify(cD2));
ok("the reloaded crown is the same crown (identical schedule hash)", !!cD2 && !!cD && cD2.hash === cD.hash, `${cD2?.hash} vs ${cD?.hash}`);
ok("the reloaded crown carries the same piece count", !!cD2 && !!cD && cD2.pieces === cD.pieces, `${cD2?.pieces} vs ${cD?.pieces}`);

console.log("§3 uniqueness — a different seed grows a different tree");
const cSecond = await ev((k) => (window.__v08Crowns ?? {})[k] ?? null, secondKey);
console.log("   second bastion:", JSON.stringify(cSecond));
ok("the second bastion stands at the same full meter (gathered 480, G=168)", !!cSecond && cSecond.gathered === 480 && Math.abs(cSecond.growth - 168) < 0.01, JSON.stringify(cSecond));
ok("the second bastion's crown is its own (a different schedule hash)", !!cSecond && !!cD && cSecond.hash !== cD.hash, `${cSecond?.hash} vs ${cD?.hash}`);

ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 400));

await browser.close();
console.log(`\nVOXEL-CROWN DRIVE: ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
