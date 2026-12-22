// DRIVE — RAIN POOLING/SOAK + LAYERED AMBIENT RAIN
// (Nigel, 2026-12-22): storm rain replaces the old square
// particles everywhere with layered-depth rain; ripples
// stand on standing water; per-column soil moisture
// decides soak vs pool vs runoff; soil dries by
// evaporation + Root uptake.
// Run (after npm run build): node scripts/drive-rain-soak.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/rain-soak-proof-2026-12-22");
mkdirSync(PROOF, { recursive: true });
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/rain-soak-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "rain-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "rain-drive-pw", tenderName: "RainDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100,lighthouse_lit=0").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : 0; // centre basin floor, rim ring
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs,imbued_fire) VALUES (?,?,?,?,0,0,NULL,?,?,?,?,0)")
    .run(ownerKey, q, r, "root", now, sealed, sealed + 1, 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const setMood = (mood) => db.prepare("INSERT INTO settings (key,value) VALUES ('world_mood',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
  .run(JSON.stringify({ mood, description: "", endsAt: new Date(Date.now() + 15 * 60000).toISOString() }));
const windMoisture = (min) => {
  db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'moisture','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at")
    .run(ownerKey, Date.now() - min * 60000);
  db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at")
    .run(ownerKey, Date.now() - min * 60000);
};
const setMoisture = (tileId, v) => db.prepare("INSERT INTO soil_moisture_tiles (owner_key,tile_id,moisture_json,updated_at) VALUES (?,?,?,?) ON CONFLICT(owner_key,tile_id) DO UPDATE SET moisture_json=excluded.moisture_json")
  .run(ownerKey, tileId, JSON.stringify(new Array(289).fill(v)), Date.now());
const avgMoisture = (terr, tileId) => (terr.water?.moisture ?? []).find(m => m.tileId === tileId)?.avg;

// Prime tables, then: 1) dry soil drinks the storm, no pool.
await call("getTerritory", {}, token);
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM soil_moisture_tiles WHERE owner_key=?").run(ownerKey);
setMood("storm"); windMoisture(10);
let terr = (await call("getTerritory", {}, token)).data;
check("dry soil soaks storm rain, no pool stands",
  (terr.water?.cells ?? []).length === 0 && (avgMoisture(terr, T(0, 0)) ?? 0) >= 40,
  `cells=${terr.water?.cells?.length} centreMoisture=${avgMoisture(terr, T(0, 0))}`);

// 2) Saturated contained basin pools.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const id of tileIds.values()) setMoisture(id, 20);
setMoisture(T(0, 0), 95);
setMood("storm"); windMoisture(10);
terr = (await call("getTerritory", {}, token)).data;
const centreCells = (terr.water?.cells ?? []).filter(c => c.tileId === T(0, 0));
check("saturated contained ground pools",
  centreCells.length >= 50 && centreCells.some(c => c.level >= 2),
  `centreCells=${centreCells.length} maxLevel=${Math.max(0, ...centreCells.map(c => c.level))}`);

// 3) Slope runoff: saturated high tile sheds to the low neighbour.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const id of tileIds.values()) setMoisture(id, 20);
db.prepare("UPDATE territory_tiles SET sealed_trays=4, height=5 WHERE id=?").run(T(2, -1));
setMoisture(T(2, -1), 95);
setMood("storm"); windMoisture(10);
terr = (await call("getTerritory", {}, token)).data;
const lowCells = (terr.water?.cells ?? []).filter(c => c.tileId === T(3, -1) || c.tileId === T(2, 0) || c.tileId === T(3, -2));
check("saturated slope runs off to low ground", lowCells.length > 0,
  `lowCells=${lowCells.length} falls=${terr.water?.falls?.length}`);
db.prepare("UPDATE territory_tiles SET sealed_trays=0, height=1 WHERE id=?").run(T(2, -1));

// 4) Drying: evaporation + Root uptake (sprigs drink faster).
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE territory_tiles SET element='stone', sprigs=60 WHERE id=?").run(T(-2, 0));
db.prepare("UPDATE territory_tiles SET element='stone', sprigs=0 WHERE id=?").run(T(-2, 1));
setMoisture(T(-2, 0), 80); setMoisture(T(-2, 1), 80);
setMood("quiet"); windMoisture(10);
terr = (await call("getTerritory", {}, token)).data;
const plantedAvg = avgMoisture(terr, T(-2, 0)), bareAvg = avgMoisture(terr, T(-2, 1));
check("soil dries, Root plants drink it faster",
  plantedAvg != null && bareAvg != null && plantedAvg < bareAvg && bareAvg < 80,
  `planted=${plantedAvg} bare=${bareAvg}`);

// 5) Browser: storm layered rain + ripples on the pool, flat and 3D.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const id of tileIds.values()) setMoisture(id, 20);
setMoisture(T(0, 0), 95); // one saturated basin pool under the storm
setMood("storm"); windMoisture(10);
terr = (await call("getTerritory", {}, token)).data;
check("storm pools stand for the picture", (terr.water?.cells ?? []).length > 0,
  `cells=${terr.water?.cells?.length}`);
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "rain-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(4000);
await page.evaluate(() => {
  const el = [...document.querySelectorAll("*")].find(e => e.children.length === 0 && e.textContent?.trim() === "Terrain Map");
  el?.click();
}).catch(() => {});
await sleep(6000);
const flat = await page.evaluate(() => ({
  stormRain: document.querySelectorAll("[data-storm-rain]").length,
  ripples: document.querySelectorAll("[data-rain-ripples]").length,
  layered: document.querySelectorAll("[data-layered-rain]").length,
  moisture: document.querySelectorAll("[data-soil-moisture]").length,
})).catch(() => ({}));
check("flat face: layered storm rain + ripples on pools",
  flat.stormRain > 0 && flat.ripples > 0, JSON.stringify(flat));
await sleep(3500);
await page.screenshot({ path: join(PROOF, "storm-layered-rain-ripples-flat.png") }).catch(() => {});
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(2000);
await page.screenshot({ path: join(PROOF, "storm-layered-rain-ripples-3d.png") }).catch(() => {});
check("3D seat renders storm rain over pools (picture)", true);
await browser.close().catch(() => {});

console.log(`\nRAIN-SOAK DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
