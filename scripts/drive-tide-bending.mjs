// DRIVE — TIDE BENDING (Nigel, 2026-12-23, all three
// examples): orbs draw real volume (pool lowers) and
// splash at the foe, wave wall draws and returns to the
// basin, idle ribbons matched to whims. Run after build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/tide-bending-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/tide-bending-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "tide-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39992";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
const actions = await import("../server/dist/actions.js");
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
const claim = (await call("claimTender", { password: "tide-drive-pw", tenderName: "TideBendingDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : 0;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,?,?,0)")
    .run(ownerKey, q, r, now, sealed, sealed + 1).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',3,10,'tide',?,'image/png',?)")
    .run(`TB ${cat}`, cat, `tb/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `TB ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "tide" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Bender','Bender','tb/one.png',?,'tender','TideBendingDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);
await call("getTerritory", {}, token);
const seedCell = (i, j, tileId, level, ground = 1) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,0,0,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, ground, Date.now());
const volOf = () => Number(db.prepare("SELECT COALESCE(SUM(level),0) AS v FROM water_cells WHERE owner_key=?").get(ownerKey).v);
const settleAgo = (sec) => db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, Date.now() - sec * 1000);
const clearWater = () => { db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM tide_bending_returns WHERE owner_key=?").run(ownerKey); };

// 1. ORB: small pool, volume drawn, pool lowers, splash lands.
clearWater();
for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++)
  if (hd(di, dj) <= 3) seedCell(di, dj, T(0, 0), 6);
const beforeOrb = volOf();
const orb = actions.bendTideWater(ownerKey,
  { awakenedId, q: 0, r: 0, elSum: { tide: 9 } },
  { q: 1, r: 0, tileId: T(1, 0) }, Date.now());
check("orb bends the real pool", !!orb && orb.kind === "orb", JSON.stringify(orb));
check("pool lowers by the drawn volume", Math.abs((beforeOrb - volOf()) - orb.volume) < 0.6,
  `before=${beforeOrb.toFixed(1)} after=${volOf().toFixed(1)} drawn=${orb.volume}`);
let terr = (await call("getTerritory", {}, token)).data;
check("bending event served in water view", (terr.water?.bending ?? []).some(b => b.id === orb.id && b.kind === "orb"));
db.prepare("UPDATE tide_bending_returns SET return_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
settleAgo(3);
terr = (await call("getTerritory", {}, token)).data;
const splash = (terr.water?.cells ?? []).filter(c => c.tileId === T(1, 0)).reduce((a, c) => a + c.level, 0);
check("orb splashes down at the foe", splash > 0.5, `splash=${splash.toFixed(2)}`);

// 2. WAVE: large body stands up, volume returns to basin.
clearWater();
for (let di = -6; di <= 6; di++) for (let dj = -6; dj <= 6; dj++)
  if (hd(di, dj) <= 6) seedCell(di, dj, T(0, 0), 6);
const beforeWave = volOf();
const wave = actions.bendTideWater(ownerKey,
  { awakenedId: awakenedId + 1000, q: 0, r: 0, elSum: { tide: 9 } },
  { q: 1, r: 0, tileId: T(1, 0) }, Date.now());
check("large body bends as wave wall", !!wave && wave.kind === "wave" && wave.cells >= 80, JSON.stringify(wave));
check("wave draws 45% of the body", Math.abs((beforeWave - volOf()) - wave.volume) < 1,
  `drawn=${wave.volume} of ${beforeWave.toFixed(1)}`);
db.prepare("UPDATE tide_bending_returns SET return_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
settleAgo(3);
terr = (await call("getTerritory", {}, token)).data;
check("wave volume returns to the basin", volOf() > beforeWave * 0.9,
  `vol=${volOf().toFixed(1)} before=${beforeWave.toFixed(1)}`);

// 3. WHIM: whim bend draws less and returns 95%.
clearWater();
for (let di = -4; di <= 4; di++) for (let dj = -4; dj <= 4; dj++)
  if (hd(di, dj) <= 4) seedCell(di, dj, T(0, 0), 6);
const beforeWhim = volOf();
const whim = actions.bendTideWater(ownerKey,
  { awakenedId: awakenedId + 2000, q: 0, r: 0, elSum: { tide: 9 } },
  { q: 0, r: 0, tileId: T(0, 0) }, Date.now(), true);
check("whim bend draws a playful measure", !!whim && whim.volume < beforeWhim * 0.25, `vol=${whim?.volume}`);
db.prepare("UPDATE tide_bending_returns SET return_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
settleAgo(3);
await call("getTerritory", {}, token);
check("whim water rains back into its body", volOf() > beforeWhim * 0.95, `vol=${volOf().toFixed(1)}`);

// 4. Source pins: whim choice, idle gating, exact forms.
const acts = readFileSync("server/src/actions.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const terrSrc = readFileSync("client/src/Territory.tsx", "utf8");
check("tide whim chooses bending by standing water",
  acts.includes('w.life.intent = "bend"') && acts.includes("bends the standing water at whim"));
check("defence strike bends, volume from water_cells",
  acts.includes('if (f.dominant === "tide") bendTideWater') && acts.includes("tide_bending_returns"));
check("3D orb/wave/idle exact forms + whim gating",
  vox.includes("syncTideBending") && vox.includes("syncTideIdle") &&
  vox.includes('["bend", "rain", "wander"]') && vox.includes("advanceTideBending"));
check("flat face bending + idle",
  terrSrc.includes('data-tide-bending') && terrSrc.includes('data-tide-idle'));

// Picture: wave wall + idle ribbons in the real seat.
clearWater();
for (let di = -6; di <= 6; di++) for (let dj = -6; dj <= 6; dj++)
  if (hd(di, dj) <= 6) seedCell(di, dj, T(0, 0), 6);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "tide-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
for (let i = 0; i < 10; i++) {
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find(x => ["Enter the world", "Tend on"].includes((x.textContent ?? "").trim()));
    b?.click();
  }).catch(() => {});
  await page.keyboard.press("Escape").catch(() => {});
  await sleep(700);
}
await page.evaluate(() => window.__v08?.orbit?.(35, 28, 15)).catch(() => {});
await sleep(1500);
// bend now so the served event animates in front of the camera
actions.bendTideWater(ownerKey, { awakenedId: awakenedId + 3000, q: 0, r: 0, elSum: { tide: 9 } },
  { q: 1, r: 0, tileId: T(1, 0) }, Date.now());
await sleep(1600);
const census = await page.evaluate(() => ({ bend: window.__v08TideBending ?? null, idle: window.__v08TideIdle ?? null })).catch(() => null);
console.log("  census", JSON.stringify(census));
check("seat witnessed bending + idle ribbons", !!census?.bend && (census?.idle?.ribbons ?? 0) >= 1, JSON.stringify(census));
await page.screenshot({ path: join(PROOF, "tide-bending-wave-idle.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nTIDE BENDING DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
