// DRIVE — HEIGHTFIELD WATER (Nigel, 2026-12-23): surface =
// ground + depth, flow to lower surfaces, volume
// conserved, bodies at different heights, basin spill
// at the lowest point, cliff waterfall, seamless
// merged surface. Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/heightfield-water-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/heightfield-water-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "hf-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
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
const claim = (await call("claimTender", { password: "hf-drive-pw", tenderName: "HeightfieldDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : (q === -2 && r === 0 ? 2 : 0); // rim round basin; hill at (-2,0); outer flat
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,?,?,0)")
    .run(ownerKey, q, r, now, sealed, sealed + 1).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,updated_at) VALUES (?,'tide',50,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=50").run(ownerKey, now);
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',3,10,'tide',?,'image/png',?)")
    .run(`WT ${cat}`, cat, `wt/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `WT ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "tide" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('RainHf','RainHf','wt/one.png',?,'tender','WaterTfDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);
const seedCell = (i, j, tileId, level, source, lake, ground) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=excluded.lake,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, source ? 1 : 0, lake ? 1 : 0, ground, Date.now());
// ensure tables exist via a territory read
await call("getTerritory", {}, token);


const settleAgo = (sec) => db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, Date.now() - sec * 1000);
const clearWater = () => db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
const cellsOf = (terr) => terr.water?.cells ?? [];
const surf = (c) => c.ground + c.level / 8;

// 1. Volume conserved + equalizes on flat ground.
clearWater(); seedCell(34, 0, T(2, 0), 8, false, false, 1); settleAgo(10);
let terr = (await call("getTerritory", {}, token)).data;
let cells = cellsOf(terr);
const vol = cells.reduce((a, c) => a + c.level, 0);
check("volume conserved (evaporation only)", vol > 7.0 && vol <= 8.01, `vol=${vol.toFixed(2)} cells=${cells.length}`);
check("water spreads and surface falls", cells.length > 7 && Math.max(...cells.map(c => c.level)) < 4,
  `max=${Math.max(...cells.map(c => c.level)).toFixed(2)}`);

// 2. Different bodies, different heights.
clearWater();
seedCell(0, 0, T(0, 0), 8, false, false, 1);       // basin body surface 2
seedCell(-34, 0, T(-2, 0), 4, false, false, 3);    // hill body surface 3.5
settleAgo(2);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
const basinSurf = Math.max(...cells.filter(c => c.tileId === T(0, 0)).map(surf));
const hillSurf = Math.max(...cells.filter(c => c.tileId === T(-2, 0)).map(surf));
check("different bodies stand at different heights", hillSurf - basinSurf > 1,
  `basin=${basinSurf.toFixed(2)} hill=${hillSurf.toFixed(2)}`);

// 3. Basin fills past rim -> spills at lowest point, surface drops.
clearWater();
// restore the rim the living world may have chewed, flatten column relief
for (const [q, r] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]])
  db.prepare("UPDATE territory_tiles SET sealed_trays=2,height=3 WHERE id=?").run(T(q, r));
try { db.prepare("UPDATE territory_column_state SET offset=0 WHERE owner_key=?").run(ownerKey); } catch {}
for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++)
  if (hd(di, dj) <= 8) seedCell(di, dj, T(0, 0), 28, false, false, 1); // surface 4.5, rim ground 3
settleAgo(30);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
const spilled = cells.filter(c => c.tileId !== T(0, 0));
const basinMaxSurf = Math.max(...cells.filter(c => c.tileId === T(0, 0)).map(surf));
check("overfull basin spills over its rim", spilled.length > 0, `spilled=${spilled.length} grounds=${JSON.stringify([...new Set(cells.map(c=>c.ground))])} maxI=${Math.max(...cells.map(c=>c.i))}`);
check("basin surface falls toward spill height", basinMaxSurf < 4.5, `surf=${basinMaxSurf.toFixed(2)}`);

// 4. Cliff: source on hill pours waterfall to lower ground.
clearWater(); seedCell(-42, 0, T(-2, 0), 8, true, false, 3); settleAgo(30); // spring at the cliff edge
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
const lowerWet = cells.filter(c => c.ground < 3 && c.level > 0.05);
check("cliff source stands as a spring (not demoted)", cells.some(c => c.source && c.tileId === T(-2, 0)));
check("waterfall reaches lower ground", lowerWet.length > 0, `lower cells=${lowerWet.length}`);
check("falls witnessed", (terr.water?.falls ?? []).length > 0, `falls=${(terr.water?.falls ?? []).length}`);

// 5. Hill edge, no basin: water does not pool there.
clearWater(); seedCell(-42, 0, T(-2, 0), 8, false, false, 3); settleAgo(60);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
const edgeCell = cells.find(c => c.i === -42 && c.j === 0);
check("hill-edge water drains downhill, no false basin", !edgeCell || edgeCell.level < 2,
  `edge level=${edgeCell?.level ?? 0}`);
check("drained water stands lower", cells.some(c => c.ground < 3 && c.level > 0.05));

// 6. Create Water rain still lands exactly where drawn.
clearWater();
const drawn = [[34,0],[35,0],[35,-1],[34,-1],[33,0],[33,1],[34,1]].map(([i,j]) => ({ i, j }));
const cw = await call("createWater", { tileId: T(2, 0), columns: drawn }, token);
terr = (await call("getTerritory", {}, token)).data;
const rainOrder = (terr.water?.rain ?? []).find(r => r.tileId === T(2, 0));
check("Create Water rain order carries drawn columns",
  !!rainOrder && (rainOrder.columns ?? []).length === 7, JSON.stringify(terr.water?.rain));

// 7. Preserved systems pinned in source.
import { readFileSync } from "node:fs";
const actions = readFileSync("server/src/actions.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
check("steam + evaporation + events preserved",
  actions.includes("water_meets_fire") && actions.includes("basin_forms") &&
  actions.includes("dam_breaks") && actions.includes("water_overflows") &&
  actions.includes("sprigCover(tile) * 0.9"));
check("merged seamless surface, no per-hex prism instancing",
  vox.includes("mergedWaterSurface") && vox.includes("internal edge: nothing drawn"));

// Picture: basin lake standing seamless in 3D.
clearWater();
for (let di = -4; di <= 4; di++) for (let dj = -4; dj <= 4; dj++)
  if (hd(di, dj) <= 4) seedCell(di, dj, T(0, 0), 6 + (hd(di, dj) % 3), true, true, 1);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "hf-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
// dismiss return/disclaimer modals, then close orbit on the pool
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
await sleep(2000);
for (let i = 0; i < 6; i++) {
  const clicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")]
      .find(x => ["Enter the world", "Tend on"].includes((x.textContent ?? "").trim()));
    if (b) { b.click(); return true; } return false;
  }).catch(() => false);
  if (!clicked) break;
  await sleep(700);
}
await page.screenshot({ path: join(PROOF, "heightfield-seamless-basin.png") }).catch(() => {});
await page.screenshot({ path: join(PROOF, "heightfield-seamless-close.png"),
  clip: { x: 220, y: 120, width: 560, height: 420 } }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nHEIGHTFIELD WATER DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
