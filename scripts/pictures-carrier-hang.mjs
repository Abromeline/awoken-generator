// pictures-carrier-hang — the hanging figure in the real /3d
// seat with Nigel's real art (carrier collision, 2026-12-14):
// an Awokin on the toUnder leg under a crown-3 island, body
// top-anchored below its road point, carried brick at its
// hands — never meshing up through the terrain.
// Run after npm run build:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/pictures-carrier-hang.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-carrier-hang-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "carrier-hang-pictures";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39992";
const PROOF = join(process.env.HOME, "workspace/carrier-collision-proof-2026-12-14");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Hang Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,2)").run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
blobs.put("hang/az.png", readFileSync(join(ART, "host-azmodundus.png")), "image/png");
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const key = `hang/az-${cat}.png`;
  blobs.put(key, readFileSync(join(ART, "pieces", `az-${cat}.png`)), "image/png");
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',6,2,'sky',?,'image/png',?)").run(`Hang ${cat}`, cat, key, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Hang ${cat}`, category: cat, rarity: "common", power: 6, toughness: 2, element: "sky" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Azmodundus','Azmodundus','hang/az.png',?,'tender','Hang Tender',?,?,3800)").run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
const placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)").run(ownerKey, ownerKey, awId, T(0, 0), now, now, 0, 0).lastInsertRowid);
// the carrier on its under leg: rim (-3.2,-0.8) at transit
// depth -7.7 to the centre column, long clock so the seat
// pictures it mid-road under the island, brick in hand
db.prepare(`INSERT INTO passive_lives
  (owner_key,placement_id,awakened_id,intent,phase,carried,source_tile_id,source_i,source_j,
   target_tile_id,target_i,target_j,from_q,from_r,from_z,to_q,to_r,to_z,started_at,ends_at,note)
  VALUES (?,?,?,'raise','toUnder',1,?, -34,0, ?,0,0, -3.2,-0.8,-7.7, 0,0,-7.7, ?, ?, 'under the island')`)
  .run(ownerKey, placementId, awId, T(-2, 0), T(0, 0), now - 60000, now + 600000);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 850, deviceScaleFactor: 0.5 });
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
  window.__finishGl = () => { try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); return true; } catch { return false; } };
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
async function stepRaf(n, label = "") {
  const r = await page.evaluate((k) => window.__stepRaf(k), n);
  lap(`stepRaf(${n}) ${label} ${JSON.stringify(r)}`);
  return r;
}
const stats = () => page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => console.log("goto slow:", String(e).slice(0, 90)));
let st = null;
for (let i = 0; i < 240; i++) {
  st = await stats();
  if (st?.tiles > 0) break;
  await stepRaf(2, `load ${i}`); await sleep(1000);
}
if (!st?.tiles) throw new Error("seat never stood");
await page.evaluate(() => window.__holdRaf());
await sleep(1000);
for (let i = 0; i < 60; i++) {
  st = await stats();
  const hang = st?.carrierCollision?.find((c) => c.phase === "toUnder");
  if (st?.columns > 0 && st.queued === 0 && hang && hang.hangBelow >= 0.99) break;
  await stepRaf(10, `build ${i}`); await sleep(700);
}
lap(`seat stats carrier=${JSON.stringify(st?.carrierCollision)} figures=${st?.figures} columns=${st?.columns}`);
for (let i = 0; i < 4; i++) {
  const pt = await page.evaluate(() => {
    const el = document.querySelector(".margin-guide-dismiss");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!pt) break;
  await page.mouse.click(pt.x, pt.y); await sleep(400);
}
await page.evaluate(() => window.__v08.orbit(-25, 2, 52));
for (let i = 0; i < 16; i++) { await stepRaf(15, `settle ${i}`); await sleep(300); }
st = await stats();
lap(`before shot carrier=${JSON.stringify(st?.carrierCollision)}`);
await page.evaluate(() => window.__finishGl());
await page.screenshot({ path: join(PROOF, "carrier-hang-seat.png"), timeout: 180000 });
lap("wrote carrier-hang-seat.png");
await browser.close().catch(() => {});
process.exit(st?.carrierCollision?.some((c) => c.phase === "toUnder" && c.hangBelow >= 0.99 && c.centreY >= 0.99) ? 0 : 1);
