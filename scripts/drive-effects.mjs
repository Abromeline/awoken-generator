// DRIVE — MATTER EFFECTS (Nigel, 2026-12-21): one effects
// system for the one game. Real fight seeded; 3D face must
// show instanced fx particles + rings from real strikes,
// flat face must draw orbit/impact SVG from the same specs.
// Run (after npm run build): node scripts/drive-effects.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/effects-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "effects-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
const PROOF = join(process.env.HOME, "workspace/effects-proof-2026-12-21");
mkdirSync(PROOF, { recursive: true });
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
  return { status: res.status, data: data?.data ?? data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "effects-drive-pw", tenderName: "EffectsDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
  if (hd(q, r) > 4) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, "fire", clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?, 'common',30,30,'fire',?,'image/png',?)")
    .run(`Fx ${cat}`, cat, `fx/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Fx ${cat}`, category: cat, rarity: "common", power: 30, toughness: 30, element: "fire" });
}
for (let k = 0; k < 3; k++) {
  const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?,?,?,'tender','EffectsDrive',?,?)")
    .run(`FxOne${k}`, `FxOne${k}`, "fx/one.png", JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,90,2,0,NULL,NULL,0)")
    .run(ownerKey, awakenedId, T(2, 0), now, now);
}
for (let k = 0; k < 3; k++)
  db.prepare("INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,size_class,max_hp,mode,mode_until,home_q,home_r) VALUES (?,?, 'fray',?,400,3,0,2,1,0,400,'',0,3,0)")
    .run(ownerKey, T(3, 0), now);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1500, height: 950 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await sleep(2500);
await page.evaluate(() => {
  const el = [...document.querySelectorAll("button, [role=button], div")].find(b => b.textContent?.trim() === "Terrain Map");
  el?.click();
});
await sleep(3000);

// Flat face: orbit/impact SVG from real strikes
let flatFx = 0, flatOrbit = 0;
await call("getTerritory", {}, token);
for (let i = 0; i < 40 && (!flatFx || !flatOrbit); i++) {
  db.prepare("UPDATE tender_progress SET battle_watermark = ? WHERE owner_key = ?").run(Date.now() - 8000, ownerKey);
  await call("getTerritory", {}, token);
  for (let j = 0; j < 12; j++) {
    await sleep(180);
    const seen = await page.evaluate(() => ({
      impact: document.querySelectorAll("[data-fx-impact] polygon").length,
      orbit: document.querySelectorAll("[data-fx-orbit] polygon").length,
    })).catch(() => ({ impact: 0, orbit: 0 }));
    flatFx = Math.max(flatFx, seen.impact); flatOrbit = Math.max(flatOrbit, seen.orbit);
    if (seen.impact > 20) await page.screenshot({ path: join(PROOF, "flat-impact.png") }).catch(() => {});
    if (flatFx && flatOrbit) break;
  }
}
check("flat face orbit shards drawn", flatOrbit > 0, `polygons ${flatOrbit}`);
check("flat face impact burst drawn", flatFx > 0, `polygons ${flatFx}`);
await page.screenshot({ path: join(PROOF, "flat-impact.png") }).catch(() => {});

// 3D face: instanced particles + rings, frame budget
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 90; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(1500);
let best = { fxParticles: 0, fxRings: 0, projectiles: 0, drawCalls: 0 };
let frameMs = [];
for (let i = 0; i < 60; i++) {
  db.prepare("UPDATE tender_progress SET battle_watermark = ? WHERE owner_key = ?").run(Date.now() - 8000, ownerKey);
  await call("getTerritory", {}, token);
  const t0 = Date.now();
  const stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  frameMs.push(Date.now() - t0);
  if (stats && (stats.fxParticles ?? 0) > best.fxParticles) {
    best = stats;
    await page.screenshot({ path: join(PROOF, "3d-matter-effects.png") }).catch(() => {});
  }
  if (best.fxParticles > 25 && best.fxRings > 0) break;
  await sleep(350);
}
check("3D instanced fx particles live", best.fxParticles > 0, JSON.stringify({ fx: best.fxParticles, rings: best.fxRings, proj: best.projectiles, calls: best.drawCalls }));
check("3D impact rings live", best.fxRings > 0, `rings ${best.fxRings}`);
check("fx pool within iPad cap", best.fxParticles <= 900, `${best.fxParticles}/900`);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(1200);
await page.screenshot({ path: join(PROOF, "3d-world.png") }).catch(() => {});
console.log(`  stats sample ms avg ${Math.round(frameMs.reduce((a, b) => a + b, 0) / frameMs.length)}`);
await browser.close();
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
