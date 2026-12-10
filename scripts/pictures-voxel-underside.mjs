// pictures-voxel-underside — the APPROVED underside in the real
// /3d seat (Nigel, 2026-12-10): the approved picture's own island
// seeded whole — centre territory raised 1 level (=1 hex), ring at
// level 1, mountain peak +4 at lattice (14,-3) — with Nigel's real
// Mor-Gul-Dunn art standing on it. Gated-rAF SwiftShader rig as in
// drive-voxel-terraform (load at working size, never resize).
// Run after npm run build:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/pictures-voxel-underside.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-underside-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39996";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "underside-proof";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
const PROOF = join(process.env.HOME, "workspace/voxel-underside-proof-2026-12-10");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Underside Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key=NULL,lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const clean = hd(q, r) <= 1;
  const sealed = q === 0 && r === 0 ? 1 : 0; // centre height 2, ring height 1
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,NULL,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? sealed : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
// the mountain: peak (14,-3) +4, rings +3/+2, stored column offsets
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const owned = [];
for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
  const d0 = hd(di, dj); let ok = true;
  for (const [dq, dr] of DIRS) {
    const dn = hd(di - 17 * dq, dj - 17 * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) ok = false;
  }
  if (ok) owned.push([di, dj]);
}
let mountain = 0;
for (const [q, r] of [[0, 0], ...DIRS]) {
  for (const [di, dj] of owned) {
    const i = 17 * q + di, j = 17 * r + dj;
    const d = hd(i - 14, j - (-3));
    if (d <= 2) {
      db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes) VALUES (?,?,?,?,?)")
        .run(ownerKey, T(q, r), i, j, 4 - d);
      mountain++;
    }
  }
}
lap(`seeded approved island, ${mountain} mountain columns`);
// Mor-Gul-Dunn, Nigel's real layered art
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
blobs.put("underside/mgd.png", readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const key = `underside/mgd-${cat}.png`;
  blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'root',?,'image/png',?)")
    .run(`Underside mgd ${cat}`, cat, key, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Underside mgd ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "root" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Mor-Gul-Dunn','Mor-Gul-Dunn','underside/mgd.png',?,'tender','Underside Tender',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
  .run(ownerKey, ownerKey, awId, T(-1, 0), now, now, -1, 0);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;

const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
await page.evaluateOnNewDocument((tok, wt) => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__rafDone = 0; window.__rafMode = "hold"; window.__rafQueue = [];
  window.requestAnimationFrame = (cb) => {
    if (window.__rafMode === "auto") return raf((t) => { cb(t); window.__rafDone++; });
    window.__rafQueue.push(cb);
    return 999999 + window.__rafQueue.length;
  };
  window.__holdRaf = () => { window.__rafMode = "hold"; };
  window.__stepRaf = (n) => {
    let ran = 0;
    for (let i = 0; i < n; i++) {
      const cbs = window.__rafQueue.splice(0);
      if (!cbs.length) break;
      for (const cb of cbs) { cb(performance.now()); ran++; window.__rafDone++; }
    }
    try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); } catch {}
    return { ran, queued: window.__rafQueue.length, done: window.__rafDone };
  };
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
    document.head.appendChild(st);
  });
  window.__finishGl = () => { try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); return true; } catch { return false; } };
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);

async function stepRaf(n, label = "") {
  const r = await page.evaluate((k) => window.__stepRaf(k), n);
  lap(`stepRaf(${n}) ${label} ${JSON.stringify(r)}`);
  return r;
}
const cam = () => page.evaluate(() => window.__v08.camera());
async function settle() {
  let c = await cam();
  for (let batch = 0; batch < 16; batch++) {
    await stepRaf(15, `settle ${batch}`);
    c = await cam();
    const d = Math.abs(c.cam.az - c.goal.az) + Math.abs(c.cam.el - c.goal.el)
      + Math.abs(c.cam.radius - c.goal.radius) / 50
      + Math.abs(c.cam.tx - c.goal.tx) / 50 + Math.abs(c.cam.ty - c.goal.ty) / 50;
    if (d < 0.012) break;
  }
  return c;
}
async function shot(name) {
  await page.evaluate(() => window.__finishGl());
  await page.screenshot({ path: join(PROOF, name) });
  lap(`shot ${name}`);
}

await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => console.log("goto slow:", String(e).slice(0, 90)));
let stats = null;
for (let i = 0; i < 240; i++) {
  const st = await page.evaluate(() => ({ v08: !!window.__v08, stats: window.__v08?.stats?.() ?? null }))
    .catch((e) => ({ err: String(e).slice(0, 120) }));
  stats = st.stats ?? null;
  if (i % 10 === 0 || st.v08) lap(`poll ${i} ${JSON.stringify(st)}`);
  if (stats?.tiles > 0) break;
  await stepRaf(2, `load ${i}`);
  await sleep(1000);
}
if (!stats?.tiles) throw new Error("seat never stood");
await page.evaluate(() => window.__holdRaf());
await sleep(1000);
for (let i = 0; i < 40; i++) {
  stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (stats?.columns > 0 && stats.queued === 0 && stats.figures >= 2) break;
  await stepRaf(10, `build ${i}`);
  await sleep(700);
}
lap(`seat standing stats ${JSON.stringify(stats)}`);
// dismiss tutorial cards
for (let i = 0; i < 4; i++) {
  const pt = await page.evaluate(() => {
    const el = document.querySelector(".margin-guide-dismiss");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!pt) break;
  await page.mouse.click(pt.x, pt.y);
  await sleep(400);
}
// 1) island three-quarter, low — joined taper + mountain point
await page.evaluate(() => window.__v08.orbit(-30, 14, 46));
await settle();
await shot("underside-01-island-mountain-realart-20261210.png");
// 2) profile-ish, near level — one on top, one on the bottom
await page.evaluate(() => window.__v08.orbit(-18, 5, 46));
await settle();
await shot("underside-02-profile-realart-20261210.png");
// 3) closer on the mountain point and layer seams
await page.evaluate(() => window.__v08.orbit(-35, 10, 30));
await settle();
await shot("underside-03-close-seams-realart-20261210.png");
console.log(`PICTURES DONE in ${((Date.now() - T0) / 1000).toFixed(1)}s stats=${JSON.stringify(stats)}`);
await browser.close();
process.exit(0);
