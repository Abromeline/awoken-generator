// DRIVE — WATER BODY GROWTH + FREE RIPPLES (Nigel,
// 2026-12-23, his pond photo): "this body of water
// hasnt grown and isnt showing ripples on the surface.
// also currently ripples are locked to each columns
// surface can you make ripples free and random over
// the whole waters joined surface?"
// Diagnosis pinned here: source/lake refill capped at
// level 8 (one hex deep) so a contained body could
// never rise/spread to fill its basin; ripples stood
// only under rain, two per column at its centre.
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/water-ripples-growth-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-ripples-growth-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39989";
process.env.WORKSHOP_PASSWORD = "ripples-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39989";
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
const claim = (await call("claimTender", { password: "ripples-drive-pw", tenderName: "RipplesDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
// Basin: centre ground 1, rim tiles ground 3, outer flat 1.
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : 0;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,?,?,0)")
    .run(ownerKey, q, r, now, sealed, sealed + 1).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const seedCell = (i, j, tileId, level, source, lake, ground) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=excluded.lake,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, source ? 1 : 0, lake ? 1 : 0, ground, Date.now());
await call("getTerritory", {}, token);
const settleAgo = (sec) => db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, Date.now() - sec * 1000);
const clearWater = () => db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
const cellsOf = (terr) => terr.water?.cells ?? [];
const surf = (c) => c.ground + c.level / 8;
const vol = (cells) => cells.reduce((a, c) => a + c.level, 0);

// 1. A contained source pond GROWS: surface rises past
//    the old one-hex cap (floor 1 + level 8 = surface 2)
//    toward the rim spill (3), spreading over the basin.
clearWater();
seedCell(0, 0, T(0, 0), 8, true, false, 1);
settleAgo(120);
let terr = (await call("getTerritory", {}, token)).data;
let cells = cellsOf(terr);
check("source pond spreads over its basin floor", cells.length > 50, `cells=${cells.length}`);
// The standing pond of Nigel's photo: body already
// spread over the basin floor, rim standing above it.
clearWater();
for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++)
  if (hd(di, dj) <= 8) seedCell(di, dj, T(0, 0), 6, true, true, 1);
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("body grows: surface rises past the old level-8 cap",
  Math.max(...cells.map(surf)) > 2.2, `maxSurf=${Math.max(...cells.map(surf)).toFixed(2)} vol=${vol(cells).toFixed(1)} cells=${cells.length}`);
const vol1 = vol(cells), surf1 = Math.max(...cells.map(surf));
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("body keeps growing with time toward the spill",
  vol(cells) > vol1 && Math.max(...cells.map(surf)) >= surf1,
  `vol ${vol1.toFixed(1)} -> ${vol(cells).toFixed(1)} surf ${surf1.toFixed(2)} -> ${Math.max(...cells.map(surf)).toFixed(2)}`);

// 2. A plain body (no source) does not conjure growth:
//    infinity stays earned.
clearWater();
seedCell(0, 0, T(0, 0), 8, false, false, 1);
settleAgo(10);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("plain body volume conserved (no unearned growth)",
  vol(cells) <= 8.01 && vol(cells) > 6.5, `vol=${vol(cells).toFixed(2)} cells=${cells.length}`);

// 3. Source pins: free ripples, ambient, all faces.
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const svg = readFileSync("client/src/MatterFxSvg.tsx", "utf8");
const terrSrc = readFileSync("client/src/Territory.tsx", "utf8");
const tableSrc = readFileSync("client/src/Table.tsx", "utf8");
check("3D ripples free random over joined bodies, reborn at new points",
  vox.includes("freeWaterRipple") && vox.includes("placeRipple(r)") &&
  vox.includes("Joined bodies") && !vox.includes("wet.forEach"));
check("flat + Table ripples ambient, sampled across the body, free per cycle",
  svg.includes("data-free-ripples") && svg.includes("cycle * 131") &&
  terrSrc.includes("free and random over the whole joined") &&
  tableSrc.includes("c.level > 0.01"));

// 4. Browser: pond standing with NO rain shows ripples;
//    census points are free (not column centres).
clearWater();
for (let di = -5; di <= 5; di++) for (let dj = -5; dj <= 5; dj++)
  if (hd(di, dj) <= 5) seedCell(di, dj, T(0, 0), 6, true, true, 1);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "ripples-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
for (let i = 0; i < 12; i++) {
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")].filter(b => b.offsetParent !== null);
    const b = btns.find(x => ["Enter the world", "Tend on"].includes((x.textContent ?? "").trim()));
    b?.click();
  }).catch(() => {});
  await page.keyboard.press("Escape").catch(() => {});
  await sleep(800);
}
await page.evaluate(() => window.__v08?.orbit?.(35, 28, 15)).catch(() => {});
await sleep(2500);
const census = await page.evaluate(() => window.__v08WaterRipples ?? null).catch(() => null);
console.log("  census", JSON.stringify(census));
check("ripples stand with no rain (ambient on the body)",
  !!census && census.count > 0 && census.bodies >= 1 && census.rainingBodies === 0,
  JSON.stringify(census));
check("ripples free random, not column-locked",
  !!census && census.freeRandom === true && census.columnLocked === false &&
  (census.points ?? []).length > 3);
// Points must not sit on column centres: column centres
// stand on the lattice x = S*(i + j/2), y = S*(sqrt3/2)*j.
const S = 8.05 / 17;
const offCentre = (census?.points ?? []).filter(([x, y]) => {
  const j = Math.round(y / (S * Math.sqrt(3) / 2));
  const i = Math.round(x / S - j / 2);
  return Math.hypot(x - S * (i + j / 2), y - S * (Math.sqrt(3) / 2) * j) > 0.03;
}).length;
check("ripple points land off column centres, across the surface",
  offCentre >= Math.ceil((census?.points?.length ?? 0) / 2),
  `offCentre=${offCentre}/${census?.points?.length ?? 0}`);
await page.screenshot({ path: join(PROOF, "free-ripples-pond.png") }).catch(() => {});
await page.screenshot({ path: join(PROOF, "free-ripples-pond-crop.png"),
  clip: { x: 220, y: 120, width: 560, height: 420 } }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nWATER RIPPLES + GROWTH DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
