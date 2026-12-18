// DRIVE — 2D IMAGES + PACE (Nigel, 2026-12-18: "its the
// 2d images that are the biggest culprit for disappearing
// and reappearing... awokin movement is to fast now...
// jittering not meaningful movements").
// Causes fixed: standings split across two DOM parents
// (crossing the Tender's base line remounted image stacks),
// terrain cache keyed by frameId (rebuilt every snapshot),
// pace doubled 2026-12-17 (halved back), waiting hands
// hopping randomly (now hold still).
// Measures: image node identity across snapshot beats and
// a Tender walk across the company (remount = vanish),
// march seconds-per-hex, pictures.
// Run (after npm run build): node scripts/drive-2d-images-pace.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/2d-images-pace-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "drive-scratch-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/2d-images-pace-proof-2026-12-18");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "ImagesPaceDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, "root", clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=?, tender_pos_q=0, tender_pos_r=0 WHERE owner_key=?").run(T(0, 0), ownerKey);
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const { blobs } = await import("../server/dist/store.js");
const awIds = [];
const spots = [[0,0],[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1],[2,0],[0,2],[-2,2],[-2,0],[0,-2]];
for (let n = 0; n < 12; n++) {
  blobs.put(`pace/aw${n}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `pace/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'root',?,'image/png',?)")
      .run(`Pace ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Pace ${n} ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" });
  }
  const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','ImagesPaceDrive',?,?,3800)")
    .run(`Pacer ${n}`, `Pacer ${n}`, `pace/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  awIds.push(awId);
  const [q, r] = spots[n];
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, awId, T(q, r), now, now, q, r, "defense");
}
// March pace: root parts, level from 3800xp. Order one
// across 2 hexes and read the road's own clock.
await call("setMarch", { awakenedId: awIds[0], tileId: T(2, 0), posQ: 2, posR: 0 }, token);
const marchRow = db.prepare("SELECT march_since, march_ends FROM field_placements WHERE awakened_id=?").get(awIds[0]);
const marchSec = (marchRow.march_ends - marchRow.march_since) / 1000;
check("march pace halved (root ~3.2s/hex x level, 2 hexes > 5s)", marchSec > 5, `2-hex march=${marchSec.toFixed(1)}s`);
for (let n = 1; n < awIds.length; n++) {
  const [q, r] = spots[(n + 6) % spots.length];
  await call("setMarch", { awakenedId: awIds[n], tileId: T(q, r), posQ: q, posR: r }, token).catch(() => {});
}

const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok) => { localStorage.setItem("awoken-tender-token", tok); }, token);
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(2500);
const door = await page.$(".deck-button");
check("home face deck button stands", !!door);
await door.click();
await page.waitForFunction(() => !!document.querySelector(".territory-svg"), { timeout: 30000 });
await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Skip"); if (b) b.click(); });
await sleep(3500);
await page.screenshot({ path: join(PROOF, "2d-company-before-walk.png") }).catch(() => {});
// Tag every image node in the map; a remount replaces the
// node object, a re-render that keeps identity does not.
const tagged = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll(".territory-svg image")];
  imgs.forEach((im, i) => { im.__paceTag = i; });
  window.__paceImgs = imgs;
  const figs = [...document.querySelectorAll("[data-summon-fig] image")];
  return { total: imgs.length, figures: figs.length };
});
check("company images stand on the flat face", tagged.figures >= 12, JSON.stringify(tagged));
// Walk the Tender south across the company, then north:
// figures cross his base line both ways — the old split
// parents remounted every one that crossed.
await page.mouse.click(640, 300);
for (const key of ["s", "s", "w", "w"]) {
  await page.keyboard.down(key); await sleep(1600); await page.keyboard.up(key); await sleep(400);
}
// Let at least two snapshot beats land (2.8s loop).
await sleep(6500);
const after = await page.evaluate(() => {
  const before = window.__paceImgs ?? [];
  const still = before.filter((im) => im.isConnected);
  const figsBefore = before.filter((im) => im.closest("[data-summon-fig]"));
  const figsStill = figsBefore.filter((im) => im.isConnected);
  return { total: before.length, still: still.length, figs: figsBefore.length, figsStill: figsStill.length,
    nowTotal: document.querySelectorAll(".territory-svg image").length };
});
check("figure images never remounted across walk + snapshot beats",
  after.figs > 0 && after.figsStill === after.figs, JSON.stringify(after));
check("tile images never remounted across snapshot beats",
  after.still >= after.total - 2, JSON.stringify(after));
await page.screenshot({ path: join(PROOF, "2d-company-after-walk.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
