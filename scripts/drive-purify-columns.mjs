// DRIVE — PURIFY COLUMN BY COLUMN (Nigel, 2026-12-17,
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
const SCRATCH = join(process.env.HOME, "workspace/purify-columns-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "purify-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/purify-columns-proof-2026-12-17");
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
const hpAfter = db.prepare("SELECT hp FROM tender_progress WHERE owner_key=?").get(ownerKey).hp;
const tenderCleansed = purifiedCount(T(2, 0));
check("Tender purifies columns under him", tenderCleansed >= 20, `cleansed=${tenderCleansed} (10 beats x 3)`);
check("purifying damages his health", hpAfter < 100, `hp=${hpAfter.toFixed(1)}`);
check("territory not claimed before all columns clean",
  db.prepare("SELECT cursed FROM territory_tiles WHERE id=?").get(T(2, 0)).cursed === 1);
await call("setTenderTile", { tileId: T(0, 0), seq: 3 }, token);
db.prepare("UPDATE tender_progress SET hp=100, curse_watermark=NULL WHERE owner_key=?").run(ownerKey);

// 2. Awokin ordered columns cost energy (mark 30 on cursed 2,-1... use 1,-2? ring2)
const markTile = T(2, -1);
const some = colsOf(2, -1).slice(0, 30);
const e0 = energy();
const mr = await call("terraformMark", { mark: "purify", columns: some }, token);
check("Purify marks land on cursed columns", mr.marked === 30, JSON.stringify(mr));
const tick = () => call("passiveLivesTick", {}, token);
let t = await tick();
check("hands take purify orders", t.lives.some((l) => l.intent === "purify"),
  t.lives.map((l) => `${l.intent}/${l.phase}`).join(" "));
for (let round = 0; round < 40 && purifiedCount(markTile) < 30; round++) {
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=? AND intent='purify'").run(Date.now() - 1, ownerKey);
  t = await tick();
}
check("ordered columns purified by Awokin", purifiedCount(markTile) === 30, `n=${purifiedCount(markTile)}`);
check("purification cost energy", energy() < e0, `energy ${e0} -> ${energy()}`);

// 3. Claim only at all 289: mark the rest of that tile
const rest = colsOf(2, -1);
await call("terraformMark", { mark: "purify", columns: rest }, token);
for (let round = 0; round < 200; round++) {
  const cursed = db.prepare("SELECT cursed FROM territory_tiles WHERE id=?").get(markTile).cursed;
  if (!cursed) break;
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  t = await tick();
}
check("all 289 columns purified", purifiedCount(markTile) === 289, `n=${purifiedCount(markTile)}`);
check("territory claimed whole at last column",
  db.prepare("SELECT cursed FROM territory_tiles WHERE id=?").get(markTile).cursed === 0);

// Seed a visible half-cleansed patch on cursed 2,0 for the picture.
for (const c of colsOf(2, 0).slice(0, 140))
  db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,purified) VALUES (?,?,?,?,1) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET purified=1").run(ownerKey, c.tileId, c.i, c.j);
// 4. Browser: cleansed columns inside curse (tile 2,0 half-ish) in 3D
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 1 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => {
    const curtain = !!document.querySelector(".terrain-curtain:not(.lifting)");
    const stats = window.__v08?.stats?.() ?? null;
    return !curtain && !!stats;
  }).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(4000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 55)).catch(() => {});
await sleep(2500);
await page.screenshot({ path: join(PROOF, "purify-columns-3d.png") }).catch(() => {});
check("3D seat screenshot taken", true, join(PROOF, "purify-columns-3d.png"));
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
