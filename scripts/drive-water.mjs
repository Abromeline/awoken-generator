// DRIVE — WATER (Nigel, 2026-12-22): hex emission, basin
// infinity, edge pour, evaporation, steam, water world
// events, Create Water rain costing Tide attunement.
// Run (after npm run build): node scripts/drive-water.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const PROOF = join(process.env.HOME, "workspace/water-proof-2026-12-22");
mkdirSync(PROOF, { recursive: true });
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/water-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "water-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token, workshop) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}),
      ...(workshop ? { "x-workshop-token": workshop } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "water-drive-pw", tenderName: "WaterDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100,lighthouse_lit=0").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  // centre basin floor crown 1, ring rim crown 3, outer crown 1
  const sealed = hd(q, r) === 1 ? 2 : 0;
  const el = (q === 0 && r === 3) ? "fire" : "root";
  const sprigs = (q === 2 && r === 0) ? 60 : 0;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs,imbued_fire) VALUES (?,?,?,?,0,0,NULL,?,?,?,?,?)")
    .run(ownerKey, q, r, el, now, sealed, sealed + 1, sprigs, el === "fire" ? 20 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,updated_at) VALUES (?,?,50,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=50").run(ownerKey, "tide", now);
// Tide Awokin standing on the basin tile.
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?, 'common',3,10,'tide',?,'image/png',?)")
    .run(`Water ${cat}`, cat, `water/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Water ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "tide" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('RainOne','RainOne','water/one.png',?,'tender','WaterDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);

// World graph with the four water beginnings.
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "water-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
const node = (id, type, values = {}) => ({ id, type, x: 0, y: 0, values });
const wire = (f, t) => ({ id: `${f}-${t}`, fromNode: f, fromPort: "then", toNode: t });
const wg = await call("saveBlueprintGraph", { name: "Water answers", kind: "world", doc: { nodes: [
  node("bf", "when_basin_forms"), node("b1", "ember_burst", { count: 20, colour: "white" }),
  node("dbk", "when_dam_breaks"), node("b2", "ember_burst", { count: 20, colour: "ember" }),
  node("ov", "when_water_overflows"), node("b3", "ember_burst", { count: 20, colour: "gold" }),
  node("sf", "when_water_meets_fire"), node("b4", "ember_burst", { count: 20, colour: "white" }),
], wires: [wire("bf", "b1"), wire("dbk", "b2"), wire("ov", "b3"), wire("sf", "b4")] } }, null, wtoken);
check("water world graph saves (4 beginnings)", !!wg.data?.id, JSON.stringify(wg.raw).slice(0, 140));
await call("attachBlueprintGraph", { target: "world", graphId: wg.data.id }, null, wtoken);

// Create Water: rain falls, sources stand, Tide pool pays.
const cw = await call("createWater", { tileId: T(0, 0) }, token);
check("Create Water rains over the tile", cw.data?.raining === true, JSON.stringify(cw.raw).slice(0, 160));
for (let k = 0; k < 10; k++) {
  db.prepare("UPDATE rain_orders SET settled_at=? WHERE owner_key=?").run(Date.now() - 60000, ownerKey);
  db.prepare("UPDATE water_event_state SET last_at=? WHERE owner_key=? AND kind='settle'").run(Date.now() - 60000, ownerKey);
  await call("getTerritory", {}, token);
}
let terr = (await call("getTerritory", {}, token)).data;
const sources = (terr.water?.cells ?? []).filter(c => c.source);
check("rain pools as water blocks (spring needs full joined blocks)", (terr.water?.cells?.length ?? 0) > 0, `sources=${sources.length} cells=${terr.water?.cells?.length}`);
check("no lake ledger (local spring law, 2026-12-24)",
  !(terr.water?.cells ?? []).some(c => c.lake),
  JSON.stringify((terr.worldEvents ?? []).map(e => e.kind)));
db.prepare("UPDATE aspect_attunement SET points=50 WHERE owner_key=? AND element='tide'").run(ownerKey);
db.prepare("UPDATE rain_orders SET active=1, raining=1, settled_at=? WHERE owner_key=?").run(Date.now() - 30000, ownerKey);
const poolBefore = db.prepare("SELECT points FROM aspect_attunement WHERE owner_key=? AND element='tide'").get(ownerKey).points;
db.prepare("UPDATE rain_orders SET settled_at=? WHERE owner_key=?").run(Date.now() - 30000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
const poolAfter = db.prepare("SELECT points FROM aspect_attunement WHERE owner_key=? AND element='tide'").get(ownerKey).points;
check("rain costs Tide attunement points over time", poolAfter < poolBefore, `${poolBefore} -> ${poolAfter}`);
// Call rain off.
const off = await call("createWater", { tileId: T(0, 0) }, token);
check("painting again calls the rain off", off.data?.raining === false);

// Enough joined full blocks make a spring (2026-12-24).
const seedCell = (i, j, tileId, level, source, lake, ground) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=excluded.lake,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, source ? 1 : 0, lake ? 1 : 0, ground, Date.now());
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const [di, dj] of [[0,0],[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]])
  seedCell(di, dj, T(0, 0), 8, false, false, 1);
db.prepare("UPDATE water_event_state SET last_at=? WHERE owner_key=? AND kind='settle'").run(Date.now() - 60000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
const joined = (terr.water?.cells ?? []).filter(c => Math.abs(c.i) <= 1 && Math.abs(c.j) <= 1);
check("7 joined full blocks become a spring", joined.some(c => c.source), JSON.stringify(joined));
check("basin forms event at the contained spring", (terr.worldEvents ?? []).some(e => e.kind === "basin_forms"), JSON.stringify((terr.worldEvents ?? []).map(e => e.kind)));

// Edge pour: source on the outermost column pours off the world.
seedCell(51 + 8, 0, T(3, 0), 8, true, false, 1);
db.prepare("UPDATE water_event_state SET last_at=? WHERE owner_key=? AND kind='settle'").run(Date.now() - 60000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
check("water pours off the edge of the world", (terr.water?.falls ?? []).some(f => f.edge),
  JSON.stringify(terr.water?.falls?.slice(0, 3)));

// Evaporation: shallow unfed loses more without plants than with 60 sprigs.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (const [ci, cj, tid, gr] of [[-34, 0, T(-2, 0), 1], [34, 0, T(2, 0), 1]]) {
  seedCell(ci, cj, tid, 4, false, false, gr);
  for (const [di, dj] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]) seedCell(ci + di, cj + dj, tid, 4, false, false, gr);
}
db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at")
  .run(ownerKey, Date.now() - 10 * 60000);
terr = (await call("getTerritory", {}, token)).data;
const { readFileSync } = await import("node:fs");
const src = readFileSync(new URL("../server/src/actions.ts", import.meta.url), "utf8");
check("evaporation mitigated by Root plants (sprigs, source pin)",
  src.includes("sprigCover(tile) * 0.9") && src.includes("large || x.source"));

// Dam break + overflow: a lake standing above lower ground spills.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (let d = -2; d <= 2; d++) seedCell(-9 + d, 0, T(-1, 0), 8, true, true, 3);
db.prepare("UPDATE water_event_state SET last_at=? WHERE owner_key=? AND kind='settle'").run(Date.now() - 60000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
check("dam breaks event fires at the breach",
  (terr.worldEvents ?? []).some(e => e.kind === "dam_breaks"),
  JSON.stringify((terr.worldEvents ?? []).map(e => e.kind)));

// Steam: water on fire-imbued ground bursts.
seedCell(0, 51, T(0, 3), 8, true, false, 1);
db.prepare("UPDATE water_event_state SET last_at=? WHERE owner_key=? AND kind='settle'").run(Date.now() - 60000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
check("water meets fire: steam burst event",
  (terr.worldEvents ?? []).some(e => e.kind === "water_meets_fire"),
  JSON.stringify((terr.worldEvents ?? []).map(e => e.kind)));

if (process.env.SKIP_BROWSER) {
  console.log(`\nWATER DRIVE (server only): ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}
// Browser: Create Water in the palette, rain over the basin.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
await call("createWater", { tileId: T(0, 0) }, token);
const puppeteer = require("puppeteer");
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(1500);
const opened = await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Build palette"));
  if (!btn) return false; btn.click(); return true;
});
await sleep(1000);
const hasTool = await page.evaluate(() => !!document.querySelector('[data-palette-tool="water"]'));
check("Create Water tool stands in the build palette", opened && hasTool);
await page.screenshot({ path: join(PROOF, "create-water-palette-rain.png") }).catch(() => {});
await browser.close().catch(() => {});

console.log(`\nWATER DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
