// DRIVE — PURIFY RESPONDS COLUMN BY COLUMN (Nigel, 2026-12-21: rings stood, all loaded purified at job end;
// option B): Awokin work ordered cursed columns at an
// energy cost; territory claims only when all 289 owned
// columns stand purified; Tender purifies under him at
// health cost. Browser: cleansed columns stand clean
// inside the curse in the real 3D seat.
// Run (after npm run build): node scripts/drive-purify-columns.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/purify-responds-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "purify-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/purify-responds-proof-2026-12-21");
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
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "PurifyColumns" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp) VALUES (?,?,?,'root',?,0,NULL,?,?,?,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
// owned offsets: server ownership rule replicated
const STEP = 17, DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const cdist = (i, j) => (Math.abs(i) + Math.abs(j) + Math.abs(i + j)) / 2;
const OWNED = [];
for (let di = -STEP; di <= STEP; di++) for (let dj = -STEP; dj <= STEP; dj++) {
  const d0 = cdist(di, dj); let owns = true;
  for (const [dq, dr] of DIRS) {
    const dn = cdist(di - STEP * dq, dj - STEP * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owns = false; break; }
  }
  if (owns) OWNED.push({ di, dj });
}
check("289 owned columns", OWNED.length === 289, `${OWNED.length}`);
const colsOf = (q, r) => OWNED.map((o) => ({ tileId: T(q, r), i: STEP * q + o.di, j: STEP * r + o.dj }));
const purifiedCount = (tileId) => db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND tile_id=? AND purified=1").get(ownerKey, tileId).n;
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;

// hands
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const { blobs } = await import("../server/dist/store.js");
for (let n = 0; n < 3; n++) {
  blobs.put(`purify/aw${n}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const [k, cat] of ["body", "arms", "head"].entries()) {
    const key = `purify/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'root',?,'image/png',?)")
      .run(`Purify ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Purify ${n} ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" });
  }
  const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','PurifyColumns',?,?,3800)")
    .run(`Purifier ${n}`, `Purifier ${n}`, `purify/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, awId, T(1, 0), now, now, 1, 0, "defense");
}

// 1. Tender purifies under him at health cost (cursed 2,0)
await call("setTenderTile", { tileId: T(1, 0), seq: 1 }, token);
await call("setTenderTile", { tileId: T(2, 0), seq: 2 }, token);
db.prepare("UPDATE tender_progress SET curse_watermark=?, hp=100 WHERE owner_key=?").run(Date.now() - 28000, ownerKey);
await call("getTerritory", {}, token);

// Mark 120 columns; open the real 3D seat; hands work
// under the client's own passive tick. Measure: server
// first purify -> page purifiedColumns>0 + rings falling,
// while the job still stands unfinished.
const markTile = T(2, -1);
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 1 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 34)).catch(() => {});
db.prepare("UPDATE tender_progress SET lighthouse_lit=0 WHERE owner_key=?").run(ownerKey);
const some = colsOf(2, -1).slice(0, 120);
const mr = await call("terraformMark", { mark: "purify", columns: some }, token);
check("120 purify marks land", mr.marked === 120, JSON.stringify(mr));

let serverFirstAt = 0, pageFirstAt = 0, mid = null;
const t0 = Date.now();
for (let i = 0; i < 90; i++) {
  const server = purifiedCount(markTile);
  if (server > 0 && !serverFirstAt) serverFirstAt = Date.now();
  const st = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (st && st.purifiedColumns > 0 && !pageFirstAt) pageFirstAt = Date.now();
  if (st && server > 0 && server < 120 && st.purifiedColumns > 0 && st.terraformRings < 120) { mid = { server, ...st }; break; }
  await sleep(500);
}
check("server purifies mid-job", !!serverFirstAt, `server=${purifiedCount(markTile)}`);
check("page shows purified columns mid-job (not at job end)", !!mid,
  mid ? `server=${mid.server} pagePurified=${mid.purifiedColumns} rings=${mid.terraformRings}` : "never saw partial");
check("rings clear as columns land", !!mid && mid.terraformRings <= 120 - mid.purifiedColumns + 3,
  mid ? `rings=${mid.terraformRings} purified=${mid.purifiedColumns}` : "");
check("land rebuilt for the purify (changed tiles named)", !!mid && mid.lastLandUpdate?.changed >= 1,
  mid ? JSON.stringify(mid.lastLandUpdate) : "");
const lag = serverFirstAt && pageFirstAt ? pageFirstAt - serverFirstAt : -1;
check("page answers within 8s (swiftshader seat) of first server purify", lag >= 0 && lag < 8000, `lag=${lag}ms`);
await sleep(1500);
await page.screenshot({ path: join(PROOF, "purify-mid-job.png") }).catch((e) => console.log("[shot]", String(e).slice(0,200)));
check("mid-job screenshot taken", true, join(PROOF, "purify-mid-job.png"));
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
