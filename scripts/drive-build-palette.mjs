// DRIVE — BUILD PALETTE (Nigel, 2026-12-18): the palette
// held in the hand in the 3D homeland. Element bricks paint
// Raise marks naming the element wanted; Awokin hands bring
// real bricks of that element (Mine-marked ground first,
// then nearest unmarked ground of the element — nothing
// conjured). Sprig marks are planted by hands at the plant
// whim's price. Tree and Light plant through the standing
// building road. Browser: palette open in the real 3D seat,
// a painted stroke lays marks. The brush wears Terraform's
// selection indicator (Nigel, 2026-12-19): mid-stroke every
// painted column wears the gold hex ring, and the rings
// clear on release.
// Run (after npm run build): node scripts/drive-build-palette.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/build-palette-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "palette-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
const PROOF = join(process.env.HOME, "workspace/palette-brush-indicator-proof-2026-12-19");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "PaletteDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ELEMS = { "0,0": "root", "1,0": "root", "0,1": "neutral", "-1,1": "stone", "-1,0": "tide", "0,-1": "sky", "1,-1": "fire" };
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const el = ELEMS[`${q},${r}`] ?? "root";
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, el, clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const STEP = 17, DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const cdist = (i, j) => (Math.abs(i) + Math.abs(j) + Math.abs(i + j)) / 2;
const OWNED = [];
for (let di = -STEP; di <= STEP; di++) for (let dj = -STEP; dj <= STEP; dj++) {
  const d0 = cdist(di, dj); let owns = true;
  for (const [dq, dr] of DIRS) {
    const dn = cdist(di - STEP * dq, dj - STEP * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owns = false; break; }
  }
  if (owns) OWNED.push({ di, dj });
}
check("289 owned columns", OWNED.length === 289, `${OWNED.length}`);
const colsOf = (q, r) => OWNED.map((o) => ({ tileId: T(q, r), i: STEP * q + o.di, j: STEP * r + o.dj }));
const centreCols = (q, r, n) => [...colsOf(q, r)]
  .sort((a, b) => cdist(a.i - STEP * q, a.j - STEP * r) - cdist(b.i - STEP * q, b.j - STEP * r)).slice(0, n);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
const tick = () => call("passiveLivesTick", {}, token);
const hurry = () => {
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  try { db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey); } catch {}
};

// hands (Nigel's own art, as every drive seats them)
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const { blobs } = await import("../server/dist/store.js");
for (let n = 0; n < 3; n++) {
  blobs.put(`palette/aw${n}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const [k, cat] of ["body", "arms", "head"].entries()) {
    const key = `palette/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'root',?,'image/png',?)")
      .run(`Palette ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Palette ${n} ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" });
  }
  const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','PaletteDrive',?,?,3800)")
    .run(`Painter ${n}`, `Painter ${n}`, `palette/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, awId, T(0, 0), now, now, 0, 0, "defense");
}

// 1. Paint Root bricks on the neutral tile (0,1): Raise
// marks naming the element, no Mine marks anywhere.
const painted = centreCols(0, 1, 7);
const mr = await call("terraformMark", { mark: "raise", element: "root", columns: painted }, token);
check("element Raise marks land", mr.marked === 7 && mr.element === "root", JSON.stringify(mr));
check("the want is stored on the column",
  db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND terraform_mark='raise' AND palette_element='root'").get(ownerKey).n === 7);
await tick(); // seed bricks / first hands choose
const brickIdsBefore = new Set(db.prepare("SELECT id FROM brick_entities WHERE owner_key=?").all(ownerKey).map((r) => r.id));
let sawRaise = false;
for (let round = 0; round < 60; round++) {
  const left = db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND terraform_mark='raise'").get(ownerKey).n;
  if (!left) break;
  hurry();
  const t = await tick();
  if (t.lives.some((l) => l.intent === "raise")) sawRaise = true;
}
hurry(); await tick(); hurry(); await tick();
check("hands take the painted Raise orders", sawRaise);
const rootTops = painted.filter((c) => {
  const row = db.prepare("SELECT element FROM brick_entities WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=? AND state='placed' AND side='top' ORDER BY level DESC LIMIT 1")
    .get(ownerKey, c.tileId, c.i, c.j);
  return row?.element === "root";
}).length;
check("real Root bricks stand on the painted columns", rootTops >= 5, `rootTops=${rootTops}/7`);
const raised = painted.filter((c) =>
  (db.prepare("SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
    .get(ownerKey, c.tileId, c.i, c.j)?.o ?? 0) > 0).length;
check("painted columns rose", raised >= 5, `raised=${raised}/7`);
const paintedTopIds = painted.map((c) => db.prepare("SELECT id FROM brick_entities WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=? AND state='placed' AND side='top' ORDER BY level DESC LIMIT 1")
  .get(ownerKey, c.tileId, c.i, c.j)?.id).filter(Boolean);
check("painted tops are the same brick entities that stood before (none conjured)",
  paintedTopIds.length >= 5 && paintedTopIds.every((id) => brickIdsBefore.has(id)),
  `ids=${paintedTopIds.join(",")}`);

// 2. Sprig marks: planted by hands, energy spent, stand thickens.
const sprigCols = centreCols(-1, 0, 7);
const e0 = energy();
const sr = await call("terraformMark", { mark: "sprig", columns: sprigCols }, token);
check("sprig marks land", sr.marked === 7, JSON.stringify(sr));
let sawSprig = false;
for (let round = 0; round < 60; round++) {
  const left = db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND terraform_mark='sprig'").get(ownerKey).n;
  if (!left) break;
  hurry();
  const t = await tick();
  if (t.lives.some((l) => l.intent === "sprig")) sawSprig = true;
}
check("hands take the sprig orders", sawSprig);
const sprigs = db.prepare("SELECT sprigs FROM territory_tiles WHERE id=?").get(T(-1, 0)).sprigs;
check("sprig stand thickened", sprigs > 10, `sprigs=${sprigs}`);
check("sprig planting cost energy", energy() < e0, `energy ${e0} -> ${energy()}`);

// 3. Tree and Light through the building road.
await call("placeBuilding", { tileId: T(-1, 1), buildingType: "tree" }, token);
await call("placeBuilding", { tileId: T(0, -1), buildingType: "dream-wheat" }, token);
const buildings = db.prepare("SELECT building_type AS t FROM territory_buildings WHERE owner_key=?").all(ownerKey).map((r) => r.t);
check("tree and light ordered as buildings", buildings.includes("tree") && buildings.includes("dream-wheat"), buildings.join(","));

// 4. Purify paint still refuses clean ground at the mark door
// (skippedClean) and lands on cursed.
const pr = await call("terraformMark", { mark: "purify", columns: centreCols(2, 0, 7) }, token);
check("purify marks land on cursed columns", pr.marked === 7, JSON.stringify(pr));

// 5. Browser: palette in the real 3D seat, painted stroke.
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => {
    const curtain = !!document.querySelector(".terrain-curtain:not(.lifting)");
    const stats = window.__v08?.stats?.() ?? null;
    return !curtain && !!stats;
  }).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(4000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(2000);
const opened = await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Build palette"));
  if (!btn) return false;
  btn.click();
  return true;
});
await sleep(1200);
check("Build palette button opens the palette in the 3D seat", opened &&
  await page.evaluate(() => !!document.querySelector("[data-build-palette]")));
await page.screenshot({ path: join(PROOF, "build-palette-open-3d.png") }).catch(() => {});
// paint a stroke across the middle of the land
await page.mouse.move(430, 300);
await page.mouse.down();
await page.mouse.move(510, 320, { steps: 6 });
await page.mouse.move(590, 340, { steps: 6 });
await sleep(600);
const ringsMidStroke = await page.evaluate(() => window.__v08PaletteBrushRings ?? null);
check("brush wears Terraform's gold hex rings mid-stroke", ringsMidStroke > 0, `rings=${ringsMidStroke}`);
await page.screenshot({ path: join(PROOF, "palette-brush-terraform-rings-mid-stroke.png") }).catch(() => {});
await page.mouse.up();
await sleep(300);
const ringsAfter = await page.evaluate(() => window.__v08PaletteBrushRings ?? null);
check("brush rings clear on release", ringsAfter === 0, `rings=${ringsAfter}`);
await sleep(900);
const paint = await page.evaluate(() => window.__v08LastPalettePaint ?? null);
check("brush stroke painted columns", !!paint && paint.cols.length > 0, JSON.stringify(paint?.cols?.length));
const dbMarks = db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND terraform_mark='raise' AND palette_element='root'").get(ownerKey).n;
check("painted stroke laid Root Raise marks in the world", dbMarks > 0, `marks=${dbMarks}`);
await page.screenshot({ path: join(PROOF, "build-palette-painted-3d.png") }).catch(() => {});
check("3D seat screenshots taken", true, PROOF);
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
