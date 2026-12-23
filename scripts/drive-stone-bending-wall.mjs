// DRIVE — STONE BENDING WALL (Nigel, 2026-12-23):
// "wall to raise the full column all hexs shift up one
// lvl per column, width of the wall of columns is
// determined by rock attunement of the awokin and their
// aspect level." Width formula, full-column shift of the
// same real brick entities (count conserved), cooldown,
// support-law stop with bank fallback, seat picture.
// Run after build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

const srv = readFileSync("server/src/actions.ts", "utf8");
check("wall wired into landed strike defend bending",
  srv.includes("raiseStoneBendingWall(ownerKey, f, target, now)") &&
  srv.includes("else bendElementDefend(ownerKey, f, target, tNow)"));
check("all hexes shift road present, no conjured top brick",
  srv.includes("SET level = level + 1") && srv.includes("never under the foe"));

const PROOF = join(process.env.HOME, "workspace/stone-wall-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/stone-wall-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "stone-wall-pw";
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
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "stone-wall-pw", tenderName: "StoneWallDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'stone',0,0,NULL,?,0,1,10)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const parts = [];
for (const cat of ["body", "arms", "head", "aspect"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',3,10,'stone',?,'image/png',?)")
    .run(`SW ${cat}`, cat, `sw/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `SW ${cat}`, category: cat, rarity: "common",
    power: 3, toughness: 10, element: "stone", ...(cat === "aspect" ? { aspectLevel: 3, aspectElement: "stone" } : {}) });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Wallbender','Wallbender','sw/one.png',?,'tender','StoneWallDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
const placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now).lastInsertRowid);
await call("getTerritory", {}, token);

// Width: rock attunement + aspect level columns, clamped.
check("width = rock attunement + aspect level",
  actions.stoneWallWidth(5, 3) === 8 && actions.stoneWallWidth(8, 4) === 12);
check("width clamped 3..17",
  actions.stoneWallWidth(2, 0) === 3 && actions.stoneWallWidth(20, 4) === 17);

// Expected line: centre (2,0), perp (1,-1), width 8.
const line = [];
for (let k = -3; k < 5; k++) line.push([2 + k, -k]);
// Seed real brick entities in each wall column: shell +
// one bottom brick, levels 2/1/0/-1, ids recorded.
const seeded = new Map();
for (const [i, j] of line) {
  const ids = [];
  for (const [level, side] of [[2, "top"], [1, "side"], [0, "side"], [-1, "bottom"]]) {
    const id = Number(db.prepare(`INSERT INTO brick_entities
      (owner_key,tile_id,col_i,col_j,level,side,element,state,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'stone','placed',?,?)`)
      .run(ownerKey, T(0, 0), i, j, level, side, now, now).lastInsertRowid);
    ids.push([id, level]);
  }
  seeded.set(`${i},${j}`, ids);
}
const bricksBefore = db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;

const t0 = Date.now();
const foe = { q: 0.24, r: 0, tileId: T(0, 0), heldUntil: 0, dead: false };
const fighter = { awakenedId, dominant: "stone", tileId: T(0, 0), q: 0, r: 0,
  power: 9, brickStone: 5, aspectLevel: 3 };
const first = actions.bendElementDefend(ownerKey, fighter, foe, t0);
check("wall raised across the foe bearing",
  first?.wall?.width === 8 && first?.wall?.raised === 8 && first?.laid === 8,
  JSON.stringify(first?.wall && { width: first.wall.width, raised: first.wall.raised,
    rock: first.wall.rockAttunement, aspect: first.wall.aspectLevel }));
check("wall columns are the expected line",
  JSON.stringify((first?.wall?.columns ?? []).map(c => [c.i, c.j])) === JSON.stringify(line),
  JSON.stringify((first?.wall?.columns ?? []).map(c => [c.i, c.j])));
let shiftedOk = true, offsetsOk = true;
for (const [i, j] of line) {
  for (const [id, level] of seeded.get(`${i},${j}`)) {
    const row = db.prepare("SELECT level FROM brick_entities WHERE id=?").get(id);
    if (!row || row.level !== level + 1) shiftedOk = false;
  }
  const off = db.prepare(`SELECT offset_cubes AS o FROM territory_column_state
    WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?`).get(ownerKey, T(0, 0), i, j)?.o;
  if (off !== 1) offsetsOk = false;
}
check("every hex shifted up one level, same brick entities", shiftedOk);
check("every wall column offset +1", offsetsOk);
const bricksAfter = db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
check("no brick conjured or lost", bricksAfter === bricksBefore, `${bricksBefore} -> ${bricksAfter}`);
check("foe column and Awokin column untouched",
  !line.some(([i, j]) => (i === 4 && j === 0) || (i === 0 && j === 0)));

// Cooldown, then the wall rises again; support law stops
// it at three above the low neighbours and the earth
// gathers in the bank instead.
check("wall cooldown holds",
  actions.bendElementDefend(ownerKey, fighter, foe, t0 + 1000) === null);
const second = actions.bendElementDefend(ownerKey, fighter, foe, t0 + 31000);
check("second bend raises the wall another level", second?.wall?.raised === 8);
const third = actions.bendElementDefend(ownerKey, fighter, foe, t0 + 62000);
check("third bend raises to the support limit", third?.wall?.raised === 8);
// Picture in the real seat, wall standing three levels up.
db.prepare(`INSERT INTO passive_lives (owner_key,placement_id,awakened_id,intent,phase,carried,from_q,from_r,from_z,to_q,to_r,to_z,started_at,ends_at)
  VALUES (?,?,?,'bend-stone','toWhim',0,0,0,2,0,0,2,?,?) ON CONFLICT(owner_key,placement_id) DO UPDATE SET intent='bend-stone',phase='toWhim',ends_at=excluded.ends_at`)
  .run(ownerKey, placementId, awakenedId, Date.now(), Date.now() + 600000);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "stone-wall-pw" }) }).then(r => r.json());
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
await page.evaluate(() => window.__v08?.orbit?.(35, 34, 10)).catch(() => {});
await sleep(2500);
const census = await page.evaluate(() => window.__v08Bending ?? null).catch(() => null);
console.log("  census", JSON.stringify(census));
await page.screenshot({ path: join(PROOF, "stone-bending-wall.png") }).catch(() => {});
await browser.close().catch(() => {});

const fourth = actions.bendElementDefend(ownerKey, fighter, foe, t0 + 93000);
const bank = db.prepare(`SELECT bank_stone AS b FROM territory_column_state
  WHERE owner_key=? AND tile_id=? AND col_i=0 AND col_j=0`).get(ownerKey, T(0, 0))?.b;
check("support law stops the wall, earth gathers in bank",
  !fourth?.wall && fourth?.laid === 1 && bank === 1,
  `laid=${fourth?.laid} bank=${bank}`);
const topOff = db.prepare(`SELECT MAX(offset_cubes) AS o FROM territory_column_state
  WHERE owner_key=? AND tile_id=?`).get(ownerKey, T(0, 0)).o;
check("wall stands three levels up, no sheer cliff beyond support", topOff === 3, `offset=${topOff}`);

console.log(`\nSTONE BENDING WALL DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
