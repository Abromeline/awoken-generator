// DRIVE — WATER HEX FLOW / LOCAL SPRINGS (Nigel,
// 2026-12-24): "i dont want each territory tracking its
// own springs. i want water hex blocks that spread
// combine and flow across the territory if enough are
// in one location they become a spring, pushing the
// flow of water to the point of least resistance.
// rivers then flow in those same directions until
// stopped by blocks they can not pass. if the water
// is running from a higher level, it can fill the
// basin and spill over at the point of least
// resistance. minecraft water physics in 6 directions"
// Keeper threshold: 7 joined full blocks (level 8).
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/water-hex-flow-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-hex-flow-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "hexflow-drive-pw";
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
const claim = (await call("claimTender", { password: "hexflow-drive-pw", tenderName: "HexFlowDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,0,1,0)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const seedCell = (i, j, level, source = false, ground = 1) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?, ?,0,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=0,ground=excluded.ground")
    .run(ownerKey, i, j, T(0, 0), level, source ? 1 : 0, ground, Date.now());
await call("getTerritory", {}, token);
const settleAgo = (sec) => db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, Date.now() - sec * 1000);
const clearAll = () => {
  db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM water_emitters WHERE owner_key=?").run(ownerKey);
  try { db.prepare("DELETE FROM territory_column_state WHERE owner_key=?").run(ownerKey); } catch {}
};
const setGround = (i, j, ground) => {
  // Column ownership is nearest tile centre; the drive
  // shapes only columns well inside tile (0,0) or (1,0).
  const tileId = i >= 9 ? T(1, 0) : T(0, 0);
  db.prepare("DELETE FROM territory_column_state WHERE owner_key=? AND col_i=? AND col_j=?").run(ownerKey, i, j);
  if (ground !== 1)
    db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes) VALUES (?,?,?,?,?)")
      .run(ownerKey, tileId, i, j, ground - 1);
};
const cellsOf = (terr) => terr.water?.cells ?? [];
const sourcesOf = (cells) => cells.filter(c => c.source);
const disc = (ci, cj, rad, level, ground = 1) => {
  for (let di = -rad; di <= rad; di++) for (let dj = -rad; dj <= rad; dj++)
    if (hd(di, dj) <= rad) seedCell(ci + di, cj + dj, level, false, ground);
};

// 1. Below threshold: 6 joined full blocks make NO spring.
clearAll();
seedCell(0, 0, 8);
for (const [di, dj] of DIRS.slice(0, 5)) seedCell(di, dj, 8);
settleAgo(10);
let terr = (await call("getTerritory", {}, token)).data;
let cells = cellsOf(terr);
check("6 joined full blocks: no spring (below Keeper threshold)",
  sourcesOf(cells).length === 0, `sources=${sourcesOf(cells).length} cells=${cells.length}`);
check("plain water still spreads/combines in 6 directions",
  cells.length > 6, `cells=${cells.length}`);

// 2. Enough in one location: 7 joined full blocks become
//    ONE spring, no emitter/territory record, and it keeps
//    pushing after time.
clearAll();
disc(0, 0, 1, 8);
settleAgo(60);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("7 joined full blocks become one spring",
  sourcesOf(cells).length === 1, JSON.stringify(sourcesOf(cells)));
check("spring stands full and water spread beyond the cluster",
  sourcesOf(cells)[0]?.level >= 8 && cells.length > 7,
  `level=${sourcesOf(cells)[0]?.level} cells=${cells.length}`);
check("no territory spring/emitter record was made",
  (terr.water?.emitters ?? []).length === 0,
  `emitters=${JSON.stringify(terr.water?.emitters)}`);
const springAt = sourcesOf(cells)[0];
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("spring keeps pushing flow over time",
  sourcesOf(cells).length >= 1 && cells.some(c => hd(c.i, c.j) >= 3 && c.level > 0.05),
  `sources=${sourcesOf(cells).length} far=${cells.filter(c => hd(c.i, c.j) >= 3).length} at=${springAt?.i},${springAt?.j}`);

// 3. Across a territory border: the joined body does not
//    know the border; one spring for the body, cells on
//    both territories.
clearAll();
disc(8, 0, 1, 8);
settleAgo(60);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("body across territory border becomes one spring",
  sourcesOf(cells).length === 1, JSON.stringify(sourcesOf(cells)));
check("water stands on both territories (border is nothing to it)",
  new Set(cells.map(c => c.tileId)).size >= 2,
  `tiles=${[...new Set(cells.map(c => c.tileId))].join(",")}`);

// 4. River to least resistance, stopped by impassable
//    blocks: pool on ground 2, channel east on ground 1,
//    walls ground 4, a lower pocket north behind a wall
//    must stay dry.
clearAll();
for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
  if (hd(i, j) > 8) continue;
  setGround(i, j, 4); // impassable walls
}
disc(0, 0, 1, 8, 2);
for (const [di, dj] of [[0,0], ...DIRS]) setGround(di, dj, 2);
for (let i = 2; i <= 14; i++) setGround(i, 0, 1); // east channel, least resistance
setGround(3, -2, 0); // lower pocket behind the wall at (3,-1)
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("river runs east down the channel",
  cells.some(c => c.i >= 6 && c.j === 0 && c.level > 0.05),
  `east=${cells.filter(c => c.j === 0 && c.i >= 6).length} cells=${cells.length}`);
check("impassable wall stops it: lower pocket behind wall stays dry",
  !cells.some(c => c.i === 3 && c.j === -2) && !cells.some(c => c.j <= -2 && c.i >= 2 && c.i <= 5),
  JSON.stringify(cells.filter(c => c.j <= -2)));
check("spring formed in the pool and stands full",
  sourcesOf(cells).length >= 1 && sourcesOf(cells).every(c => c.level >= 8),
  JSON.stringify(sourcesOf(cells)));

// 5. Basin fills and spills at the point of least
//    resistance: floor ground 1, rim ground 3, one low
//    rim column east ground 2, channel beyond ground 1.
clearAll();
for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
  if (hd(i, j) > 8) continue;
  setGround(i, j, hd(i, j) <= 2 ? 1 : 3);
}
setGround(3, 0, 2); // lowest rim point
for (let i = 4; i <= 12; i++) setGround(i, 0, 1);
disc(0, 0, 1, 8, 1);
settleAgo(600);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
const outside = cells.filter(c => hd(c.i, c.j) > 3);
check("basin filled past its floor surface",
  Math.max(...cells.map(c => c.ground + c.level / 8)) > 2,
  `maxSurf=${Math.max(...cells.map(c => c.ground + c.level / 8)).toFixed(2)} cells=${cells.length}`);
check("spill runs out the low rim point east",
  outside.some(c => c.i >= 4 && c.j === 0 && c.level > 0.05),
  `outside=${JSON.stringify(outside.slice(0, 12))}`);
check("no spill over the high rim elsewhere",
  outside.every(c => c.ground < 3) &&
  outside.filter(c => c.level > 0.5).every(c => c.j === 0 && c.i > 3),
  `offenders=${JSON.stringify(outside.filter(c => c.ground >= 3 || (c.level > 0.5 && !(c.j === 0 && c.i > 3))))}`);

// 6. Higher plain water (no spring seeded) fills and
//    spills the same way — volume, not a territory flag.
clearAll();
for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
  if (hd(i, j) > 8) continue;
  setGround(i, j, hd(i, j) <= 2 ? 1 : 3);
}
setGround(3, 0, 2);
for (let i = 4; i <= 12; i++) setGround(i, 0, 1);
disc(0, 0, 2, 12, 1); // higher water: surface 2.5 over the floor
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("higher water spreads, fills basin, spills low rim",
  cells.some(c => c.i >= 4 && c.j === 0 && c.level > 0.05) &&
  cells.filter(c => hd(c.i, c.j) > 3).every(c => c.ground < 3) &&
  cells.filter(c => hd(c.i, c.j) > 3 && c.level > 0.5).every(c => c.j === 0 && c.i > 3),
  `cells=${cells.length} offenders=${JSON.stringify(cells.filter(c => hd(c.i, c.j) > 3 && (c.ground >= 3 || (c.level > 0.5 && !(c.j === 0 && c.i > 3)))))}`);

// 7. Source pins: local rule, least resistance, all faces,
//    no territory spring road.
const actions = readFileSync("server/src/actions.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const terrSrc = readFileSync("client/src/Territory.tsx", "utf8");
const tableSrc = readFileSync("client/src/Table.tsx", "utf8");
check("spring rule is local joined full blocks, threshold named",
  actions.includes("WATER_SPRING_FULL_BLOCKS = 7") && actions.includes("promoteLocalSprings"));
check("no per-territory source promotion road remains",
  !actions.includes("source_promote") && !actions.includes("sourcesHere"));
check("least-resistance routing in the flow",
  actions.includes("POINT OF LEAST RESISTANCE") && actions.includes("maxDiff >= 0.25"));
check("spring drawn on all faces (3D cap, flat + Table marks)",
  vox.includes("__v08WaterSprings") && terrSrc.includes("data-water-spring") &&
  tableSrc.includes("data-water-spring"));

if (process.env.SKIP_BROWSER) {
  console.log(`\nWATER HEX FLOW DRIVE (server only): ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}
// Picture: spring pool + river east in the real 3D seat.
clearAll();
for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
  if (hd(i, j) > 8) continue;
  setGround(i, j, 4);
}
disc(0, 0, 1, 8, 2);
for (const [di, dj] of [[0,0], ...DIRS]) setGround(di, dj, 2);
for (let i = 2; i <= 14; i++) setGround(i, 0, 1);
settleAgo(120);
await call("getTerritory", {}, token);
const puppeteer = require("puppeteer");
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "hexflow-drive-pw" }) }).then(r => r.json());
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
const census = await page.evaluate(() => window.__v08WaterSprings ?? null).catch(() => null);
console.log("  census", JSON.stringify(census));
check("3D seat draws the local spring, territory not tracked",
  !!census && census.count >= 1 && census.territoryTracked === false, JSON.stringify(census));
await page.screenshot({ path: join(PROOF, "water-hex-flow-3d.png"), timeout: 45000 }).catch(() => {});
await page.screenshot({ path: join(PROOF, "water-hex-flow-close.png"),
  clip: { x: 220, y: 120, width: 560, height: 420 }, timeout: 45000 }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nWATER HEX FLOW DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
