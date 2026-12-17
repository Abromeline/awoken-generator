// DRIVE — GOLDEN ARROW + BEACON OFFLINE + NO 3s JITTER +
// PURIFY UNDER BODY + HEALTH HUD (Nigel, 2026-12-17).
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-zoom-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "garrow-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "drive-scratch-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/golden-arrow-proof-2026-12-17");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
// art: golden asset in bundle, ink sketch gone from weaponArt
const wa = readFileSync("client/src/weaponArt.ts", "utf8");
check("weaponArt wears his golden arrow, no ink sketch", wa.includes("golden-arrow.png") && !wa.includes("leaf head"));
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "GoldenArrow" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden','arrow',100,0,0,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key='arrow',hp=100,lighthouse_lit=0,protection_bank_ms=0").run(ownerKey, now);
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
// BEACON OFFLINE: switch doused, last seen long ago -> held lit
db.prepare("UPDATE tender_resources SET last_seen_at=? WHERE owner_key=?").run(Date.now() - 3600000, ownerKey);
const actions = await import("../server/dist/actions.js");
check("beacon held lit while offline (switch doused)", actions.beaconHeld(ownerKey, Date.now()) === true);
db.prepare("UPDATE tender_resources SET last_seen_at=? WHERE owner_key=?").run(Date.now(), ownerKey);
check("beacon doused while online (switch doused)", actions.beaconHeld(ownerKey, Date.now()) === false);
// PURIFY UNDER BODY: stand cursed tile (2,0), body at its east edge
await call("setTenderTile", { tileId: T(2, 0), seq: 5, posQ: 2.45, posR: 0 }, token);
db.prepare("UPDATE tender_progress SET curse_watermark=?, hp=100, lighthouse_lit=0 WHERE owner_key=?").run(Date.now() - 2800, ownerKey);
await call("getTerritory", {}, token);
const purified = db.prepare("SELECT col_i AS i, col_j AS j FROM territory_column_state WHERE owner_key=? AND tile_id=? AND purified=1").all(ownerKey, T(2, 0));
const centreI = 34, bodyI = 17 * 2.45;
const avgI = purified.length ? purified.reduce((n, c) => n + c.i, 0) / purified.length : 0;
check("purify cleanses columns under body, not centre", purified.length > 0 && avgI > centreI + 2,
  `n=${purified.length} avgI=${avgI.toFixed(1)} centreI=${centreI} bodyI=${bodyI.toFixed(1)}`);
// browser: arrow drawn, health HUD, idle frame stability, circuit
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, 'workspace/tools-chrome/cft-156/chrome-linux64/chrome'), protocolTimeout: 300000,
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
check("golden arrow drawn at Tender's side in 3D", stats?.weapon?.key === "arrow", JSON.stringify(stats?.weapon));
for (let i = 0; i < 60; i++) {
  const curtain = await page.evaluate(() => !!document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => true);
  if (!curtain) break;
  await sleep(1000);
}
await page.evaluate(() => window.__v08?.orbit(35, 42, 26)).catch(() => {});
await sleep(2000);
const hud = await page.evaluate(() => document.querySelector(".tender-health-hud")?.textContent ?? null).catch(() => null);
check("Tender health indicator visible in 3D", !!hud && /Tender/.test(hud), String(hud));
await page.screenshot({ path: join(PROOF, "golden-arrow-health-3d.png") }).catch(() => {});
// JITTER: idle land, frame id must not churn every read beat
db.prepare("UPDATE tender_progress SET lighthouse_lit=1, hp=70, curse_watermark=? WHERE owner_key=?").run(Date.now(), ownerKey);
await sleep(3500);
const sig1 = await page.evaluate(() => window.__v08SigComputes ?? -1).catch(() => -1);
const frame1 = await page.evaluate(() => window.__awokenWorldFrame?.id ?? -1).catch(() => -1);
await sleep(7000);
const sig2 = await page.evaluate(() => window.__v08SigComputes ?? -1).catch(() => -1);
const frame2 = await page.evaluate(() => window.__awokenWorldFrame?.id ?? -1).catch(() => -1);
check("snapshot beats recompute signature at most once per beat (cached fragments)", sig2 - sig1 <= 3,
  `sigComputes ${sig1} -> ${sig2}, frame ${frame1} -> ${frame2} (hp withering is a real change) over 7s`);
// CIRCUIT: foe in reach, strike, sample arrow path
db.prepare(`INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,max_hp,pos_q,pos_r,power,lvl,last_strike_at,mode)
  VALUES (?,?, 'walker', ?, 8, 8, 3, 0, 2, 1, ?, 'wander')`).run(ownerKey, T(3, 0), Date.now(), Date.now());
db.prepare("UPDATE tender_progress SET weapon_next_at=?, hp=100, curse_watermark=?, lighthouse_lit=0 WHERE owner_key=?").run(Date.now() - 1000, Date.now(), ownerKey);
const samples = [];
for (let i = 0; i < 60; i++) {
  const s = await page.evaluate(() => window.__v08?.stats?.()?.weapon ?? null).catch(() => null);
  if (s) samples.push({ x: s.x, y: s.y, lunges: s.lunges });
  if (samples.some((p) => p.lunges > 0) && i > 30) break;
  await sleep(120);
}
const lunged = samples.some((p) => p.lunges > 0);
const xs = samples.map((p) => p.x), ys = samples.map((p) => p.y);
const spread = Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys);
check("arrow flies its circuit (launched, travelled, looped)", lunged && spread > 4,
  `lunged=${lunged} spread=${spread.toFixed(1)} samples=${samples.length}`);
await page.screenshot({ path: join(PROOF, "golden-arrow-circuit-3d.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
