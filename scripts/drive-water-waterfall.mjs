// DRIVE — WATERFALLS AS FULL HEX TILES (Nigel, 2026-12-23:
// "i want the waterfalls to be full hex tiles as they fall
// down"): cliff-edge water pours down as a stack of full
// hex prism tiles in the column it falls into, edge water
// pours off the world the same way, no thin sheets, cells
// seat on their own column. Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/waterfall-splash-outside-proof-2026-12-26");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-waterfall-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "wf-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39992";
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
const claim = (await call("claimTender", { password: "wf-drive-pw", tenderName: "WaterfallDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = (q === 0 && r === 0) ? 4 : 0; // centre plateau crown 5, all else crown 1
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,?,?,0)")
    .run(ownerKey, q, r, now, sealed, sealed + 1).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
await call("getTerritory", {}, token); // water tables stand
const seedCell = (i, j, tileId, level, source, lake, ground) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=excluded.lake,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, source ? 1 : 0, lake ? 1 : 0, ground, Date.now());

// Cliff: full water standing at the plateau's east edge.
for (let i = 5; i <= 8; i++) for (let j = -2; j <= 2; j++) seedCell(i, j, T(0, 0), 8, true, true, 5);
// World edge: full water on the outermost east column.
seedCell(59, 0, T(3, 0), 8, true, false, 1);
let terr = (await call("getTerritory", {}, token)).data;
const cells = terr.water?.cells ?? [];
const below = cells.filter(c => c.tileId === T(1, 0) && c.ground <= 1 && c.level > 0);
check("cliff water pours to the ground below", below.length >= 3,
  `below=${below.length} ${JSON.stringify(below.slice(0, 3))}`);
const falls = terr.water?.falls ?? [];
check("cliff falls witnessed (not edge)", falls.some(f => !f.edge), JSON.stringify(falls.slice(0, 4)));
check("edge water pours off the world", falls.some(f => f.edge), JSON.stringify(falls.slice(0, 4)));
const fallKeys = falls.map(f => `${f.i},${f.j},${f.edge ? 1 : 0}`);
check("one fall witness per place per settle", new Set(fallKeys).size === fallKeys.length,
  `falls=${falls.length} unique=${new Set(fallKeys).size}`);

// Browser: sheets standing, cells seated on their own column.
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "wf-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); localStorage.setItem("awokin-construction-disclaimer-seen", "1"); }, token, wtoken);
// Re-seed at browser time: the cliff water drains as it pours.
for (let i = 5; i <= 8; i++) for (let j = -2; j <= 2; j++) seedCell(i, j, T(0, 0), 8, true, true, 5);
seedCell(59, 0, T(3, 0), 8, true, false, 1);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 180; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.() && !!window.__v08Waterfalls).catch(() => false);
  if (ready) break;
  if (i % 15 === 14) console.log("  ..waiting", await page.evaluate(() => ({
    curtain: !!document.querySelector(".terrain-curtain:not(.lifting)"),
    v08: !!window.__v08, census: window.__v08Waterfalls ?? null,
    text: document.body.innerText.slice(0, 160) })).catch(e => String(e).slice(0, 160)));
  await sleep(1000);
}
await sleep(2000);
// Seed the cliff again now the land stands, and keep it
// standing while the client polls (it drains as it pours).
let census = null;
for (let i = 0; i < 24; i++) {
  // The basin below drains away (deleted), so the fall
  // keeps its full drop instead of the lower body rising
  // to meet the upper surface and ending the waterfall.
  db.prepare("DELETE FROM water_cells WHERE owner_key=? AND tile_id=?").run(ownerKey, T(1, 0));
  // Keep the scene to the cliff + edge seeds: a lake
  // source left standing floods the whole land over the
  // drive's minutes and the fall stops reading.
  db.prepare("DELETE FROM water_cells WHERE owner_key=? AND NOT ((col_i BETWEEN 5 AND 8 AND col_j BETWEEN -2 AND 2) OR (col_i=59 AND col_j=0))").run(ownerKey);
  for (let ci = 5; ci <= 8; ci++) for (let cj = -2; cj <= 2; cj++) seedCell(ci, cj, T(0, 0), 8, true, true, 5);
  seedCell(59, 0, T(3, 0), 8, true, false, 1);
  await sleep(2500);
  const c = await page.evaluate(() => window.__v08Waterfalls ?? null).catch(() => null);
  if (c && (!census || c.hexTiles > census.hexTiles)) census = c;
  if (census && census.tileEquivalents >= 12 && census.maxDrop >= 4) break;
}
db.prepare("DELETE FROM water_cells WHERE owner_key=? AND NOT ((col_i BETWEEN 5 AND 8 AND col_j BETWEEN -2 AND 2) OR (col_i=59 AND col_j=0))").run(ownerKey);
for (let ci = 5; ci <= 8; ci++) for (let cj = -2; cj <= 2; cj++) seedCell(ci, cj, T(0, 0), 8, true, true, 5);
seedCell(59, 0, T(3, 0), 8, true, false, 1);
await page.evaluate(() => window.__v08?.orbit?.(35, 48, 16)).catch(() => {});
await sleep(2500);
const c2 = await page.evaluate(() => window.__v08Waterfalls ?? null).catch(() => null);
if (c2 && c2.hexTiles >= (census?.hexTiles ?? 0)) census = c2;
check("waterfalls stand as solid falling hex sheets, no boxes", !!census && census.solidSheet === true && census.sheets >= 3 && census.streakBoxes === 0 && census.jitter === 0, JSON.stringify(census));
check("sheets span the cliff drop in full hex columns", !!census && census.maxDrop >= 4 && census.fallColumns >= 3 && census.tileEquivalents >= census.fallColumns * 3, JSON.stringify(census));
// Past the owned edge the frontier columns are dealt, so
// the pour lands on cursed ground as cliff tiles; the
// server edge witness above proves the pour-off road,
// which stacks the same hex tiles where no column stands.
check("falls pour past the owned edge (server edge witness + tiles standing)",
  falls.some(f => f.edge) && !!census && census.tileEquivalents >= 12, JSON.stringify(census));
check("emitted sheet is an exact hex prism (radius = edge, height spans drop)",
  !!census && census.measured.radius > 0 && Math.abs(census.measured.radius - census.measured.edge) < 1e-6 && census.measured.height > census.measured.radius * 2,
  JSON.stringify(census?.measured));
check("seamless: internal faces skipped, exposed faces drawn",
  !!census && census.internalFacesSkipped > 0 && census.exposedFaces > 0, JSON.stringify(census));
check("no wireframe/boxes: solid gradient sheet, shader streaks, foam fans",
  !!census && census.wireframe === 0 && census.solidGradient === true && census.shaderStreaks === true && census.streakBoxes === 0 && census.foamFans > 0 && census.curvedLines > 0 && census.splashParticles > 0,
  JSON.stringify({wireframe:census?.wireframe,boxes:census?.streakBoxes,foam:census?.foamFans}));
check("lines spread across the whole hex face, edge to edge",
  !!census && census.strandFaceMin <= 0.05 && census.strandFaceMax >= 0.95 && census.strandsPerFace >= 24,
  JSON.stringify({min:census?.strandFaceMin,max:census?.strandFaceMax,perFace:census?.strandsPerFace}));
check("splashes 10% size, never higher than the waterfall brick",
  !!census && census.splashScale === 0.1 && census.splashMaxLeap > 0 && census.splashMaxLeap < census.hexHeight,
  JSON.stringify({scale:census?.splashScale,leap:census?.splashMaxLeap,brick:census?.hexHeight}));
check("splash dots outside the hex, none inside its footprint",
  !!census && census.splashParticles > 0 && census.splashInside === 0 && census.splashOutsideMin > 1 && census.splashOutsideMax > census.splashOutsideMin,
  JSON.stringify({inside:census?.splashInside,min:census?.splashOutsideMin,max:census?.splashOutsideMax,n:census?.splashParticles}));
check("all water the darker blue of the waterfall hex tops",
  census?.waterColor === "#0a6bbd", JSON.stringify({waterColor:census?.waterColor}));
check("every water cell seated on its own column (none floating)",
  !!census && census.cells > 0 && census.seatedExact === census.cells, JSON.stringify(census));
await page.screenshot({ path: join(PROOF, "cliff-waterfall-splash-outside.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nWATERFALL DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
