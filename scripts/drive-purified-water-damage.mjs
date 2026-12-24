// DRIVE — PURIFIED WATER DAMAGE (Nigel, 2026-12-24):
// "purified water damages any cursed beings that are
// in it." Keeper measure: 1 HP/second tick, accrued by
// settled time. Water is purified on purified ground:
// a purified territory, or a purified column inside a
// territory still being cleansed. Run after build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/purified-water-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/purified-water-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "purified-drive-pw";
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
const claim = (await call("claimTender", { password: "purified-drive-pw", tenderName: "PurifiedDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  // (2,0) and (3,0) stay cursed: purified-column and
  // cursed-water cases live there.
  const cursed = (q === 2 || q === 3) && r === 0 ? 1 : 0;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',?,0,NULL,?,0,1,0)")
    .run(ownerKey, q, r, cursed, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
await call("getTerritory", {}, token);

const seedWater = (i, j, tileId, level = 8) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,0,0,1,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET tile_id=excluded.tile_id,level=excluded.level,ground=1")
    .run(ownerKey, i, j, tileId, level, Date.now());
const seedBeing = (tileId, q, r, hp = 100) => Number(db.prepare(
  "INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,size_class,max_hp,pinned_beats,home_q,home_r) VALUES (?,?,?, ?,?,?,?,?,1,0,?,99,?,?)")
  .run(ownerKey, tileId, "walker", Date.now(), hp, q, r, 1, hp, q, r).lastInsertRowid);
const hpOf = (id) => db.prepare("SELECT hp FROM homeland_wanderers WHERE id=?").get(id)?.hp;
const settleBattleAgo = (sec) =>
  db.prepare("UPDATE tender_progress SET battle_watermark=? WHERE owner_key=?").run(Date.now() - sec * 1000, ownerKey);

// Cases, all pinned so feet cannot leave the water:
// A purified territory water (0,0) col 0,0
// B purified column inside cursed territory (2,0) col 34,0
// C cursed water (3,0) col 51,0 — must not bite
// D dry purified ground (1,0) — ground attrition only
seedWater(0, 0, T(0, 0));
seedWater(34, 0, T(2, 0));
db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,purified) VALUES (?,?,?,?,1) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET purified=1")
  .run(ownerKey, T(2, 0), 34, 0);
seedWater(51, 0, T(3, 0));
const A = seedBeing(T(0, 0), 0, 0);
const B = seedBeing(T(2, 0), 2, 0);
const C = seedBeing(T(3, 0), 3, 0);
const D = seedBeing(T(1, 0), 1, 0);
settleBattleAgo(4);
let terr = (await call("getTerritory", {}, token)).data;
const cells = terr.water?.cells ?? [];
check("served water names purified cells (territory + purified column, not cursed)",
  cells.find(c => c.i === 0 && c.j === 0)?.purified === true &&
  cells.find(c => c.i === 34 && c.j === 0)?.purified === true &&
  cells.find(c => c.i === 51 && c.j === 0)?.purified === false,
  JSON.stringify(cells.map(c => [c.i, c.purified])));
check("purified column in cursed territory bites ~1 HP/s (4s ≈ 4)",
  hpOf(B) < 97 && hpOf(B) > 94, `hp=${hpOf(B)}`);
check("cursed water does not bite", hpOf(C) === 100, `hp=${hpOf(C)}`);
check("purified territory water bites beyond dry-ground attrition",
  hpOf(A) < hpOf(D) - 2.5, `wet=${hpOf(A)} dry=${hpOf(D)}`);
const hits = terr.water?.purifiedHits ?? [];
check("hits witnessed for served faces",
  hits.some(h => h.wandererId === B) && hits.some(h => h.wandererId === A) &&
  !hits.some(h => h.wandererId === C),
  JSON.stringify(hits));

// Felling: 2 HP in purified water, 4 settled seconds.
const E = seedBeing(T(2, 0), 2, 0, 2);
settleBattleAgo(4);
terr = (await call("getTerritory", {}, token)).data;
check("purified water fells a cursed being left in it",
  hpOf(E) === undefined, `hp=${hpOf(E)}`);
check("felling hit witnessed",
  (terr.water?.purifiedHits ?? []).some(h => h.wandererId === E && h.felled),
  JSON.stringify(terr.water?.purifiedHits));

// Source pins: one measure, both grounds, all faces.
const actions = readFileSync("server/src/actions.ts", "utf8");
const table = readFileSync("server/src/table.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const flat = readFileSync("client/src/Territory.tsx", "utf8");
const tableFace = readFileSync("client/src/Table.tsx", "utf8");
check("Keeper tick named once, homeland + Table read it",
  actions.includes("PURIFIED_WATER_DAMAGE_PER_SEC = 1") &&
  table.includes("PURIFIED_WATER_DAMAGE_PER_SEC"));
check("visible effect on all faces (3D splash/ring, flat + Table marks)",
  vox.includes("__v08PurifiedWater") && vox.includes("syncPurifiedWaterHits") &&
  flat.includes("data-purified-water-hit") && tableFace.includes("data-purified-water-hit"));
check("purified water reads brighter on flat + Table",
  flat.includes("data-purified-water") && tableFace.includes("data-purified-water"));

if (process.env.SKIP_BROWSER) {
  console.log(`\nPURIFIED WATER DRIVE (server only): ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}
// Picture: purified pool + a cursed being standing in it.
for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++)
  if (hd(di, dj) <= 2) seedWater(di, dj, T(0, 0));
seedBeing(T(0, 0), 0, 0, 100);
settleBattleAgo(2);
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
  body: JSON.stringify({ password: "purified-drive-pw" }) }).then(r => r.json());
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
const census = await page.evaluate(() => window.__v08PurifiedWater ?? null).catch(() => null);
console.log("  census", JSON.stringify(census));
check("3D seat draws purified water glow", !!census && census.cells >= 1, JSON.stringify(census));
await page.screenshot({ path: join(PROOF, "purified-water-3d.png"), timeout: 45000 }).catch(() => {});
await page.screenshot({ path: join(PROOF, "purified-water-close.png"),
  clip: { x: 220, y: 120, width: 560, height: 420 }, timeout: 45000 }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nPURIFIED WATER DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
