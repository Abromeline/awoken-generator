// DRIVE — WATER-EMITTING BRICKS (Nigel, 2026-12-23, all
// three examples): spring brick emits forever, waterlogged
// bricks drip beneath when water touches, outlet brick is
// driven by the reservoir behind it. No Tide attunement,
// no energy. Passive Tide: each body over 13 hexes on
// purified land raises passive Tide attunement gain.
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/water-emitters-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-emitters-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39987";
process.env.WORKSHOP_PASSWORD = "em-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39987";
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
const claim = (await call("claimTender", { password: "em-drive-pw", tenderName: "EmitterDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
// Hill tile (-2,0) sealed 2 (ground 3), rim round basin, rest flat ground 1.
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : (q === -2 && r === 0 ? 2 : 0);
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,?,?,0)")
    .run(ownerKey, q, r, now, sealed, sealed + 1).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
// Tide pool EMPTY and energy watched: emitters must cost neither.
db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,updated_at) VALUES (?,'tide',0,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=0").run(ownerKey, now);
const seedCell = (i, j, tileId, level, source, lake, ground) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=excluded.lake,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, source ? 1 : 0, lake ? 1 : 0, ground, Date.now());
await call("getTerritory", {}, token);
const settleAgo = (sec) => db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, Date.now() - sec * 1000);
const clearAll = () => { db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM water_emitters WHERE owner_key=?").run(ownerKey); };
const cellsOf = (terr) => terr.water?.cells ?? [];
const tidePoints = () => Number(db.prepare("SELECT points FROM aspect_attunement WHERE owner_key=? AND element='tide'").get(ownerKey)?.points ?? 0);
const energy = () => Number(db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey)?.energy ?? 0);

// 1. SPRING BRICK on the hill edge: emits forever, waterfall
//    to lower ground, no Tide, no energy.
clearAll();
let r = await call("placeWaterEmitter", { kind: "spring", columns: [{ tileId: T(-2, 0), i: -42, j: 0 }] }, token);
check("spring brick placed", r.data.placed === 1, JSON.stringify(r.data).slice(0, 160));
settleAgo(60);
let terr = (await call("getTerritory", {}, token)).data;
let cells = cellsOf(terr);
check("spring emits a standing source", cells.some(c => c.i === -42 && c.j === 0 && c.source && c.level >= 8),
  JSON.stringify(cells.filter(c => c.source)));
check("spring water falls to lower ground (waterfall/river)", cells.some(c => c.ground < 3 && c.level > 0.05),
  `lower=${cells.filter(c => c.ground < 3).length}`);
check("emitters served in water view", (terr.water?.emitters ?? []).some(e => e.kind === "spring"));
const e0 = energy();
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("spring still emitting after time (forever)", cells.some(c => c.i === -42 && c.source && c.level >= 8));
check("no energy spent by emitters", energy() >= e0 - 0.001, `energy ${e0} -> ${energy()}`);

// paint again lifts it
r = await call("placeWaterEmitter", { kind: "spring", columns: [{ tileId: T(-2, 0), i: -42, j: 0 }] }, token);
check("painting spring again lifts it", r.data.lifted === 1, JSON.stringify(r.data).slice(0, 120));

// 2. WATERLOGGED: dry sleeps; water touching drips beneath
//    to the lowest neighbour.
clearAll();
r = await call("placeWaterEmitter", { kind: "waterlogged", columns: [{ tileId: T(-2, 0), i: -42, j: 0 }] }, token);
check("waterlogged brick placed", r.data.placed === 1);
settleAgo(60);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("dry waterlogged brick sleeps (no conjured water)", cells.length === 0, `cells=${cells.length}`);
// fill: standing water touching it on the hill
seedCell(-41, 0, T(-2, 0), 8, true, false, 3);
settleAgo(60);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("wet waterlogged brick drips to lower ground", cells.some(c => c.ground < 3 && c.level > 0.05),
  `lower=${cells.filter(c => c.ground < 3).length} cells=${cells.length}`);

// 3. OUTLET: reservoir behind drives flow out the face and
//    truly drains; dry behind = dormant; paint turns it.
clearAll();
// outlet at hill edge (-42,0) ground3, reservoir behind at (-41,0)
r = await call("placeWaterEmitter", { kind: "outlet", columns: [{ tileId: T(-2, 0), i: -42, j: 0 }] }, token);
check("outlet brick placed, aimed downhill", r.data.placed === 1 &&
  (r.data.emitters ?? []).some(e => e.kind === "outlet"), JSON.stringify(r.data.emitters));
settleAgo(60);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
check("outlet with dry reservoir is dormant", cells.length === 0, `cells=${cells.length}`);
seedCell(-41, 0, T(-2, 0), 16, false, false, 3); // plain reservoir, not source
settleAgo(120);
terr = (await call("getTerritory", {}, token)).data; cells = cellsOf(terr);
const behind = cells.find(c => c.i === -41 && c.j === 0);
check("outlet pours to lower ground", cells.some(c => c.ground < 3 && c.level > 0.05),
  `lower=${cells.filter(c => c.ground < 3).length}`);
check("plain reservoir truly drains through outlet", !behind || behind.level < 16,
  `behind=${behind?.level ?? 0}`);
const dirBefore = (terr.water?.emitters ?? []).find(e => e.kind === "outlet")?.dir;
r = await call("placeWaterEmitter", { kind: "outlet", columns: [{ tileId: T(-2, 0), i: -42, j: 0 }] }, token);
const dirAfter = (r.data.emitters ?? []).find(e => e.kind === "outlet")?.dir;
check("painting outlet again turns it to aim", r.data.turned === 1 && dirAfter === ((dirBefore + 1) % 6),
  `${dirBefore} -> ${dirAfter}`);

// 4. PASSIVE TIDE: body over 13 purified hexes pays; 13 or
//    fewer does not. Pool starts at 0; only passive pays here
//    (no rain order, emitters cleared).
clearAll();
db.prepare("UPDATE aspect_attunement SET points=0 WHERE owner_key=? AND element='tide'").run(ownerKey);
// 19-hex body in the basin (radius 2 = 19 columns)
for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++)
  if (hd(di, dj) <= 3) seedCell(di, dj, T(0, 0), 8, false, false, 1);
settleAgo(600); // 10 min absence cap
terr = (await call("getTerritory", {}, token)).data;
check("passive Tide body counted (>13 purified hexes)", (terr.water?.passiveTide?.bodies ?? 0) >= 1,
  JSON.stringify(terr.water?.passiveTide));
check("passive Tide points paid into pool", tidePoints() > 0, `tide=${tidePoints().toFixed(4)}`);
// small body: 7 hexes pays nothing
clearAll();
db.prepare("UPDATE aspect_attunement SET points=0 WHERE owner_key=? AND element='tide'").run(ownerKey);
// Contain the small body with a raised ring of columns, so
// it truly stands at 7 hexes (uncontained it would spread
// past 13 and rightly count).
for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++)
  if (hd(di, dj) === 2) {
    db.prepare("DELETE FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?").run(ownerKey, T(0, 0), di, dj);
    db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes) VALUES (?,?,?,?,2)")
      .run(ownerKey, T(0, 0), di, dj);
  }
for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++)
  if (hd(di, dj) <= 1) seedCell(di, dj, T(0, 0), 8, false, false, 1);
settleAgo(600);
terr = (await call("getTerritory", {}, token)).data;
check("body of 13 or fewer pays no passive Tide",
  (terr.water?.passiveTide?.bodies ?? 0) === 0 && tidePoints() === 0,
  `bodies=${terr.water?.passiveTide?.bodies} tide=${tidePoints()}`);

// 5. Source pins: palette tools + exact-hex rendering + no cost road.
const actions = readFileSync("server/src/actions.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const terr2 = readFileSync("client/src/Territory.tsx", "utf8");
check("palette carries all three emitter tools",
  terr2.includes('"Spring Brick"') && terr2.includes('"Waterlogged"') && terr2.includes('"Outlet Brick"'));
check("emitters drawn as exact hex prisms (hex law)",
  vox.includes("__v08WaterEmitters") && vox.includes("PRISM_R = S/sqrt3"));
check("no Tide/energy road in emitter settle",
  !/WATER-EMITTING BRICKS[\s\S]{0,4000}spendAttunement/.test(actions));

// Picture: all three standing by the basin/hill in 3D.
clearAll();
try { db.prepare("UPDATE territory_column_state SET offset_cubes=0 WHERE owner_key=?").run(ownerKey); } catch {}
await call("placeWaterEmitter", { kind: "spring", columns: [{ tileId: T(-2, 0), i: -42, j: 0 }] }, token);
await call("placeWaterEmitter", { kind: "waterlogged", columns: [{ tileId: T(0, 0), i: 3, j: 0 }, { tileId: T(0, 0), i: 3, j: -1 }, { tileId: T(0, 0), i: 2, j: 1 }] }, token);
await call("placeWaterEmitter", { kind: "outlet", columns: [{ tileId: T(1, 0), i: 17, j: 0 }] }, token);
for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++)
  if (hd(di, dj) <= 3) seedCell(di, dj, T(0, 0), 6, true, true, 1);
settleAgo(30);
await call("getTerritory", {}, token);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "em-drive-pw" }) }).then(r => r.json());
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
const census = await page.evaluate(() => window.__v08WaterEmitters ?? null).catch(() => null);
console.log("  census", JSON.stringify(census));
check("3D seat draws all three emitter kinds",
  !!census && census.spring >= 1 && census.waterlogged >= 1 && census.outlet >= 1, JSON.stringify(census));
await page.screenshot({ path: join(PROOF, "water-emitters-3d.png") }).catch(() => {});
await page.screenshot({ path: join(PROOF, "water-emitters-close.png"),
  clip: { x: 220, y: 120, width: 560, height: 420 } }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nWATER EMITTERS DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
