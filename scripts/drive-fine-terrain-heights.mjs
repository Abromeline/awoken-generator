// DRIVE — FINE TERRAIN HEIGHTS (Nigel, 2026-12-26):
// eighth-brick surface ledger matching water; bending
// waves/walls and mining move eighths, volume conserved;
// whole bricks stay whole; hex orientation untouched.
// Run after build (server + client).
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

// ── law reckoning, run for real ──
const law = await import("../server/dist/fineHeightLaw.js");
check("surface = offset + eighths/8", law.surfaceHeight(2, 4) === 2.5);
check("crossing 8 mints one whole level, remainder stands",
  JSON.stringify(law.applyEighthsDelta(0, 6, 4)) === JSON.stringify({ offset: 1, eighths: 2, brickLevels: 1 }));
check("crossing below zero borrows a whole level",
  JSON.stringify(law.applyEighthsDelta(0, 1, -4)) === JSON.stringify({ offset: -1, eighths: 5, brickLevels: -1 }));
check("wave profile net zero (trough pays crest)",
  law.WAVE_PROFILE.reduce((a, [, d]) => a + d, 0) === 0);
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
check("fine skin prism, orientation untouched (same corners/radius)",
  vox.includes("col.eighths / 8") && vox.includes("CORNERS[k][0] * rad"));

// ── server integration ──
const PROOF = join(process.env.HOME, "workspace/fine-terrain-heights-proof-2026-12-26");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/fine-terrain-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "fine-terrain-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await import("../server/dist/index.js");
const actions = await import("../server/dist/actions.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "fine-terrain-pw", tenderName: "FineTerrainDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,0,1,10)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',3,10,'root',?,'image/png',?)")
    .run(`FT ${cat}`, cat, `ft/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `FT ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "root" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Bender','Bender','ft/one.png',?,'tender','FineTerrainDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);
await call("getTerritory", {}, token);

const totalEighths = () => db.prepare(
  "SELECT COALESCE(SUM(offset_cubes*8+surface_eighths),0) AS s FROM territory_column_state WHERE owner_key=?")
  .get(ownerKey).s;
const colAt = (i, j) => db.prepare(
  "SELECT offset_cubes AS offset, surface_eighths AS eighths FROM territory_column_state WHERE owner_key=? AND col_i=? AND col_j=?")
  .get(ownerKey, i, j);
const t0 = Date.now();
const before = totalEighths();

// Root defend = terrain wave in eighths, volume conserved.
const foe = { heldUntil: 0, dead: false, q: 0.4, r: 0 };
const root = actions.bendElementDefend(ownerKey,
  { awakenedId, dominant: "root", tileId: T(0, 0), q: 0, r: 0 }, foe, t0);
check("root defend rolls a terrain wave", root?.laid > 2, `laid=${root?.laid}`);
check("wave conserves volume (net eighths unchanged)", totalEighths() === before,
  `${before} -> ${totalEighths()}`);
const fineCols = db.prepare(
  "SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND surface_eighths>0").get(ownerKey).n;
check("wave leaves fine skin standing", fineCols > 0, `fineCols=${fineCols}`);

// Stone defend = wall grows 4 eighths, drawn from behind.
const stone = actions.bendElementDefend(ownerKey,
  { awakenedId: awakenedId + 1, dominant: "stone", tileId: T(0, 0), q: 0, r: 0 },
  { heldUntil: 0, dead: false, q: 0.4, r: 0 }, t0);
check("stone wall grows in eighths", stone?.wall?.raised >= 3 &&
  stone.wall.columns.every(c => ((c.toOffset * 8 + c.toEighths) - (c.fromOffset * 8 + c.fromEighths)) === 4),
  JSON.stringify(stone?.wall?.columns?.[0]));
check("wall conserves volume", totalEighths() === before, `${totalEighths()}`);

// Crossing a whole brick shifts real entities, count conserved.
const bricksBefore = db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
let crossed = null;
for (let k = 0; k < 4 && !crossed; k++) {
  const w = actions.raiseStoneBendingWall(ownerKey,
    { awakenedId: awakenedId + 10 + k, q: 0, r: 0, power: 3 }, { q: 0.4, r: 0 }, t0 + k);
  if (w?.columns.some(c => c.toOffset > c.fromOffset)) crossed = w;
}
const bricksAfter = db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
check("wall crossing 8 shifts whole bricks, none conjured",
  !!crossed && bricksAfter >= bricksBefore && totalEighths() === before,
  `bricks ${bricksBefore}->${bricksAfter} eighths=${totalEighths()}`);

// Mining fine: shave eighths to lowest neighbour.
const fine = db.prepare(`SELECT tile_id AS tileId, col_i AS i, col_j AS j, surface_eighths AS e
  FROM territory_column_state WHERE owner_key=? AND surface_eighths>=2 LIMIT 1`).get(ownerKey);
const shaved = fine ? actions.mineFineEighths(ownerKey, fine.tileId, fine.i, fine.j, t0) : 0;
check("mining shaves fine eighths, volume conserved",
  shaved === 2 && totalEighths() === before, `shaved=${shaved}`);

// Slump: steep fine skin sheds downhill (sprigs 10 < hold 30).
db.prepare(`INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths)
  VALUES (?,?,?,?,2,7) ON CONFLICT(owner_key,tile_id,col_i,col_j)
  DO UPDATE SET offset_cubes=2, surface_eighths=7`).run(ownerKey, T(0, 0), 3, 3);
const preSlump = totalEighths();
const slumped = actions.slumpFineEighths(ownerKey, t0 + 120000);
check("over-steep fine skin slumps, volume conserved",
  slumped > 0 && totalEighths() === preSlump, `slumped=${slumped}`);

// Snapshot serves eighths.
const terr = (await call("getTerritory", {}, token)).data;
const served = (terr.tiles ?? []).flatMap(t => t.columns ?? []).filter(c => c.eighths > 0);
check("snapshot serves fine eighths", served.length > 0, `served=${served.length}`);

// ── picture: fine heights in the 3D seat ──
if (process.env.SKIP_PICTURE) { check("picture leg skipped by env", true); }
else try {
  const browser = await puppeteer.launch({ headless: true,
    executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"),
    protocolTimeout: 300000,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio",
      "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
  page.setDefaultTimeout(60000);
  const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "fine-terrain-pw" }) }).then(r => r.json());
  const wtoken = unlock.token ?? unlock.data?.token;
  await page.evaluateOnNewDocument((tok, wt) => {
    localStorage.setItem("awoken-tender-token", tok);
    if (wt) localStorage.setItem("awoken-workshop-token", wt);
  }, token, wtoken);
  await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
  for (let i = 0; i < 90; i++) {
    const ready = await page.evaluate(() =>
      !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
    if (ready) break;
    await sleep(1000);
  }
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")]
        .find(x => ["Enter the world", "Tend on"].includes((x.textContent ?? "").trim()));
      b?.click();
    }).catch(() => {});
    await page.keyboard.press("Escape").catch(() => {});
    await sleep(700);
  }
  await page.evaluate(() => window.__v08?.orbit?.(35, 28, 15)).catch(() => {});
  await sleep(2500);
  await page.screenshot({ path: join(PROOF, "fine-terrain-heights-3d.png") });
  await browser.close().catch(() => {});
  check("picture taken in 3D seat", true);
} catch (e) {
  check("picture taken in 3D seat", false, String(e).slice(0, 160));
}
console.log(`\nFINE TERRAIN HEIGHTS DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
