// DRIVE — TENDER WEAPON IN 3D + WALK THE CURSE (Nigel,
// 2026-12-17). Server: step onto cursed ground unwarded,
// curse withers him, weapon referee strikes cursed foe.
// Browser: weapon drawn at his side in 3D, lunges.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-zoom-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "tweapon-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-scratch";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/tender-weapon-3d-proof-2026-12-17");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "WeaponWalk" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden','swordshield',100,0,0,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key='swordshield',hp=100,lighthouse_lit=0,protection_bank_ms=0").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height) VALUES (?,?,?,'root',?,0,NULL,?,?,1)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
// cursed foe beside the cursed tile he will walk onto
db.prepare(`INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,max_hp,pos_q,pos_r,power,lvl,last_strike_at,mode)
  VALUES (?,?, 'walker', ?, 8, 8, 2, 0, 2, 1, ?, 'wander')`).run(ownerKey, T(2, 0), now, now);
// 1. walk clean -> cursed, no warding raised
await call("setTenderTile", { tileId: T(1, 0), seq: 1 }, token);
const step = await call("setTenderTile", { tileId: T(2, 0), seq: 2 }, token).catch(e => ({ err: String(e) }));
check("Tender walks onto cursed ground unwarded", step.tileId === T(2, 0), JSON.stringify(step));
// 2. curse withers him there (watermark backdated 30s)
db.prepare("UPDATE tender_progress SET curse_watermark=?, hp=100 WHERE owner_key=?").run(Date.now() - 30000, ownerKey);
let terr = await call("getTerritory", {}, token);
const hpAfter = db.prepare("SELECT hp FROM tender_progress WHERE owner_key=?").get(ownerKey).hp;
check("curse withers him while he stands there", hpAfter < 100, `hp=${hpAfter}`);
// 3. weapon referee strikes the cursed foe in reach
db.prepare("UPDATE tender_progress SET weapon_next_at=? WHERE owner_key=?").run(Date.now() - 5000, ownerKey);
terr = await call("getTerritory", {}, token);
const strikes = terr.weaponStrikes ?? [];
check("weapon strikes cursed enemy from his stand", strikes.length > 0, JSON.stringify(strikes.slice(-2)));
check("tender stand serves weaponKey", terr.tender?.weaponKey === "swordshield", JSON.stringify(terr.tender));
// browser: weapon drawn in 3D + lunge on fresh strike
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let stats = null;
for (let i = 0; i < 90; i++) {
  stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (stats?.weapon) break;
  await sleep(1000);
}
check("weapon drawn at Tender's side in 3D (sword+shield)", stats?.weapon?.key === "swordshield" && stats.weapon.shield, JSON.stringify(stats?.weapon));
await page.evaluate(() => window.__v08?.orbit(35, 42, 60)).catch(() => {});
for (let i = 0; i < 60; i++) {
  const curtain = await page.evaluate(() => !!document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => true);
  if (!curtain) break;
  await sleep(1000);
}
await sleep(1500);
await page.screenshot({ path: join(PROOF, "tender-weapon-3d.png") }).catch(() => {});
// fresh foe + strike while watching: lunge drawn
db.prepare(`INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,max_hp,pos_q,pos_r,power,lvl,last_strike_at,mode)
  VALUES (?,?, 'walker', ?, 8, 8, 2, 0, 2, 1, ?, 'wander')`).run(ownerKey, T(2, 0), Date.now(), Date.now());
db.prepare("UPDATE tender_progress SET weapon_next_at=?, hp=100, curse_watermark=? WHERE owner_key=?").run(Date.now() - 1000, Date.now(), ownerKey);
await call("getTerritory", {}, token);
let lunges = 0;
for (let i = 0; i < 30; i++) {
  stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  lunges = stats?.weapon?.lunges ?? 0;
  if (lunges > 0) break;
  await sleep(1000);
}
check("weapon lunges at struck foe in 3D", lunges > 0, `lunges=${lunges}`);
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
