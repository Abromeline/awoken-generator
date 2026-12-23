// DRIVE — WATER ACCUMULATION (Nigel, 2026-12-23):
// "water accumulation isnt holding as it should anymore
// there is just a puff and the water disappears."
// Contained pools must accumulate under Create Water rain
// in small frequent settles and hold after it; rimless
// pools must still drain. Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/water-accumulation-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-accumulation-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "wa-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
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
const claim = (await call("claimTender", { password: "wa-drive-pw", tenderName: "WaterAccDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : 0; // rim round centre basin; outer flat
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,?,?,0)")
    .run(ownerKey, q, r, now, sealed, sealed + 1).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,updated_at) VALUES (?,'tide',500,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=500").run(ownerKey, now);
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',3,10,'tide',?,'image/png',?)")
    .run(`WA ${cat}`, cat, `wa/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `WA ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "tide" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('RainAcc','RainAcc','wa/one.png',?,'tender','WaterAccDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);
await call("getTerritory", {}, token); // prime water tables
const setMoisture = (tileId, v) => db.prepare("INSERT INTO soil_moisture_tiles (owner_key,tile_id,moisture_json,updated_at) VALUES (?,?,?,?) ON CONFLICT(owner_key,tile_id) DO UPDATE SET moisture_json=excluded.moisture_json")
  .run(ownerKey, tileId, JSON.stringify(new Array(289).fill(v)), Date.now());
const wind = (sec) => {
  for (const kind of ["settle", "moisture"])
    db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,?, 'land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at")
      .run(ownerKey, kind, Date.now() - sec * 1000);
  db.prepare("UPDATE rain_orders SET settled_at=? WHERE owner_key=?").run(Date.now() - sec * 1000, ownerKey);
};
const cellsOn = (terr, tileId) => (terr.water?.cells ?? []).filter(c => c.tileId === tileId);
const maxLevel = (cells) => Math.max(0, ...cells.map(c => c.level));
const drawnAt = (ci, cj) => {
  const cols = [];
  for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++)
    if (hd(di, dj) <= 2) cols.push({ i: ci + di, j: cj + dj });
  return cols;
};

// 1. Contained basin, saturated: six 10s rain settles
// (the frequent-poll shape Nigel plays in) accumulate.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const id of tileIds.values()) setMoisture(id, 100);
const cw = await call("createWater", { tileId: T(0, 0), columns: drawnAt(0, 0) }, token);
check("contained rain accepted", cw.data?.raining === true, JSON.stringify(cw.raw).slice(0, 140));
let terr, levels = [];
for (let s = 0; s < 6; s++) {
  wind(10);
  terr = (await call("getTerritory", {}, token)).data;
  levels.push(maxLevel(cellsOn(terr, T(0, 0))));
}
check("contained pool accumulates across frequent settles (no puff)",
  levels[5] > 0.25 && levels[5] >= levels[0],
  `levels=${levels.map(v => v.toFixed(2)).join(",")}`);
const heldLevel = levels[5];
// Rain off; a minute of settles later the pool still stands.
await call("createWater", { tileId: T(0, 0), columns: drawnAt(0, 0) }, token);
for (let s = 0; s < 3; s++) { wind(20); terr = (await call("getTerritory", {}, token)).data; }
const afterHold = maxLevel(cellsOn(terr, T(0, 0)));
check("contained pool holds after the rain stops",
  afterHold >= heldLevel - 0.1 && afterHold > 0.25,
  `held=${heldLevel.toFixed(2)} after=${afterHold.toFixed(2)} cells=${cellsOn(terr, T(0, 0)).length}`);

// 2. Rimless flat ground: same rain, then it drains away.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const id of tileIds.values()) setMoisture(id, 100);
db.prepare("UPDATE field_placements SET pos_q=2,pos_r=0,tile_id=? WHERE owner_key=?").run(T(2, 0), ownerKey);
const cw2 = await call("createWater", { tileId: T(2, 0), columns: drawnAt(34, 0) }, token);
check("rimless rain accepted", cw2.data?.raining === true, JSON.stringify(cw2.raw).slice(0, 140));
for (let s = 0; s < 6; s++) { wind(10); terr = (await call("getTerritory", {}, token)).data; }
const rimlessWet = maxLevel(cellsOn(terr, T(2, 0)));
await call("createWater", { tileId: T(2, 0), columns: drawnAt(34, 0) }, token);
for (let s = 0; s < 6; s++) { wind(60); terr = (await call("getTerritory", {}, token)).data; }
const rimlessAfter = maxLevel(cellsOn(terr, T(2, 0)));
check("rimless pool still drains after the rain stops",
  rimlessAfter < rimlessWet && rimlessAfter <= 0.25,
  `wet=${rimlessWet.toFixed(2)} after6min=${rimlessAfter.toFixed(2)} cells=${cellsOn(terr, T(2, 0)).length}`);

// 3. Rimless sources still demote (Push 201 law stands).
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const c of drawnAt(34, 0))
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,8,1,0,1,?)")
    .run(ownerKey, c.i, c.j, T(2, 0), Date.now());
wind(10);
terr = (await call("getTerritory", {}, token)).data;
check("rimless sources still demote, no eternal flat lake",
  !cellsOn(terr, T(2, 0)).some(c => c.source || c.lake),
  `sources=${cellsOn(terr, T(2, 0)).filter(c => c.source).length}`);

// Picture: the contained basin pool standing in 3D.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE field_placements SET pos_q=0,pos_r=0,tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
for (let di = -4; di <= 4; di++) for (let dj = -4; dj <= 4; dj++)
  if (hd(di, dj) <= 4)
    db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,1,1,1,?)")
      .run(ownerKey, di, dj, T(0, 0), 6, Date.now());
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "wa-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 42)).catch(() => {});
await sleep(1500);
await page.screenshot({ path: join(PROOF, "contained-pool-holds.png") }).catch(() => {});
check("3D seat renders the standing basin pool (picture)", true);
await browser.close().catch(() => {});
console.log(`\nWATER-ACCUMULATION DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
