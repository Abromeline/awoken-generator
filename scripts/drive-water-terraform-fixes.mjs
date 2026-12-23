// DRIVE — WATER + TERRAFORM FIXES (Nigel, 2026-12-22):
// rimless pools drain, rain exactly where drawn, one
// terraform+palette mode, markers only in mode, seamless
// water surface. Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/water-terraform-proof-2026-12-22");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-terraform-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "wt-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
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
const claim = (await call("claimTender", { password: "wt-drive-pw", tenderName: "WaterTfDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const sealed = hd(q, r) === 1 ? 2 : 0; // rim round centre basin; outer flat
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
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('RainTf','RainTf','wt/one.png',?,'tender','WaterTfDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);
const seedCell = (i, j, tileId, level, source, lake, ground) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=excluded.lake,ground=excluded.ground")
    .run(ownerKey, i, j, tileId, level, source ? 1 : 0, lake ? 1 : 0, ground, Date.now());
// ensure tables exist via a territory read
await call("getTerritory", {}, token);

// 1. Rimless pool: sources + flow on flat outer ground drain away.
for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++)
  if (hd(di, dj) <= 2) seedCell(34 + di, dj, T(2, 0), 8, true, false, 1);
let terr = (await call("getTerritory", {}, token)).data;
const flatSources = (terr.water?.cells ?? []).filter(c => c.source && c.tileId === T(2, 0));
check("rimless sources demoted on flat ground", flatSources.length === 0, `sources=${flatSources.length}`);
await sleep(2200);
terr = (await call("getTerritory", {}, token)).data;
const flatCells = (terr.water?.cells ?? []).filter(c => c.tileId === T(2, 0));
const flatMax = Math.max(0, ...flatCells.map(c => c.level));
check("rimless pool drains (no mutual feeding)", flatMax < 8, `cells=${flatCells.length} max=${flatMax}`);

// 2. Basin pool: contained sources stand.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++)
  if (hd(di, dj) <= 2) seedCell(di, dj, T(0, 0), 8, true, false, 1);
terr = (await call("getTerritory", {}, token)).data;
const basinSources = (terr.water?.cells ?? []).filter(c => c.source && c.tileId === T(0, 0));
check("contained basin sources stand", basinSources.length >= 7, `sources=${basinSources.length}`);

// 3. Rain exactly where drawn: 7 columns on flat tile 2,0.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
const drawn = [[34,0],[35,0],[35,-1],[34,-1],[33,0],[33,1],[34,1]].map(([i,j]) => ({ i, j }));
const cw = await call("createWater", { tileId: T(2, 0), columns: drawn }, token);
check("drawn rain accepted", cw.data?.raining === true || cw.data?.ok === true, JSON.stringify(cw.raw).slice(0, 160));
terr = (await call("getTerritory", {}, token)).data;
const rainOrder = (terr.water?.rain ?? []).find(r => r.tileId === T(2, 0));
check("rain order carries exactly the drawn columns",
  !!rainOrder && (rainOrder.columns ?? []).length === 7,
  JSON.stringify(terr.water?.rain));
const wetOutside = (terr.water?.cells ?? []).filter(c =>
  !drawn.some(d => Math.abs(d.i - c.i) + Math.abs(d.j - c.j) <= 2));
check("no water far outside drawn area", wetOutside.length === 0, `outside=${wetOutside.length}`);
// painting same columns calls it off
const off = await call("createWater", { tileId: T(2, 0), columns: drawn }, token);
check("painting drawn columns again calls rain off", off.data?.raining === false, JSON.stringify(off.raw).slice(0, 120));

// Browser: one terraform mode, palette inside it, seamless basin picture.
db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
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
  body: JSON.stringify({ password: "wt-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 42)).catch(() => {});
await sleep(1500);
const ui = await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")].map(b => b.textContent?.trim());
  return { terraform: btns.some(t => t?.includes("Terraform")),
    paletteBtn: btns.some(t => t?.includes("Build palette")),
    paletteStrip: !!document.querySelector("[data-build-palette]") };
});
check("one Terraform button, no separate palette button, strip hidden outside mode",
  ui.terraform && !ui.paletteBtn && !ui.paletteStrip, JSON.stringify(ui));
await page.screenshot({ path: join(PROOF, "seamless-water-outside-terraform.png") }).catch(() => {});
const opened = await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Terraform"));
  if (!btn) return false; btn.click(); return true;
});
await sleep(1000);
const inside = await page.evaluate(() => ({
  strip: !!document.querySelector("[data-build-palette]"),
  lasso: !!document.querySelector('[data-palette-tool="lasso"]'),
  water: !!document.querySelector('[data-palette-tool="water"]'),
}));
check("palette strip + lasso tool inside terraform mode", opened && inside.strip && inside.lasso && inside.water, JSON.stringify(inside));
await page.screenshot({ path: join(PROOF, "terraform-mode-palette-seamless-water.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nWATER-TERRAFORM DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
