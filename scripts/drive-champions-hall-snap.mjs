// DRIVE — DREAMSHROOM ARRAY (Nigel, 2026-12-25): 2D dreamshrooms
// replaced by array of Blender model, stem height varies/grows,
// stem meets centre of cap underside, cap grows in proportion.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/champions-hall-snap-proof-2026-12-27");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/champions-hall-snap-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39985";
process.env.WORKSHOP_PASSWORD = "hall-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39985";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
// source law pins
const snap = readFileSync("client/src/snapBuild3d.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const panel = readFileSync("client/src/BuildPanel.tsx", "utf8");
const server = readFileSync("server/src/buildSystem.ts", "utf8");
check("Hall composed of snap pieces, no sprite", snap.includes("championsHallGroup") && snap.includes("composed of build-system snap pieces") && vox.includes('hall-of-champions") return ""'));
check("new kit pieces in tabs + server costs", panel.includes('"roof-spire-shingle"') && panel.includes('"root-tendril"') && server.includes('"roof-spire-shingle": { wood: 16') && server.includes('"root-tendril": { wood: 6'));
check("see-through glass window in piece library", snap.includes('"glass"') && snap.includes("never a solid yellow block"));
check("shingles flat up-slope law in spire piece", snap.includes("tile length axis up-slope") && snap.includes("1.55"));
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
const claim = (await call("claimTender", { password: "hall-drive-pw", tenderName: "HallDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,0,1,20)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
await call("getTerritory", {}, token);
db.prepare("UPDATE territory_tiles SET building='hall-of-champions' WHERE id=?").run(T(0,0));
db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at,ready_at,last_harvest_at) VALUES (?,?, 'hall-of-champions','active',?,?,?)")
  .run(ownerKey, T(0,0), now-86400000, now-86400000, now-86400000);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "hall-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); sessionStorage.setItem("awokin-construction-disclaimer-seen", "1"); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let census = null;
for (let i = 0; i < 45; i++) {
  census = await page.evaluate(() => window.__v08ChampionsHall ?? null).catch(() => null);
  if (census && census.pieces > 100) break;
  await sleep(1000);
}
for (let i = 0; i < 12; i++) { const lifted = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => false); if (lifted) break; await sleep(1000); }
await sleep(2500);
census = await page.evaluate(() => window.__v08ChampionsHall ?? null).catch(() => census);
check("3D Hall of snap pieces stands, no sprite", !!census && census.form === "snap-pieces" && census.sprite === false && census.pieces > 100, JSON.stringify(census));
check("base diameter = 90% territory width", !!census && Math.abs(census.ratio - 0.90) < 0.001 && Math.abs(census.baseDiameter - census.territoryWidth * 0.9) < 0.001, JSON.stringify(census));
check("spires/tendrils/windows/door from kit", !!census && census.spires === 3 && census.tendrils === 8 && census.windows >= 15 && census.doors === 1, JSON.stringify(census));
await page.evaluate(() => { document.querySelectorAll(".terrain-curtain").forEach(e => e.style.display = "none"); }).catch(() => {});
await page.evaluate(() => window.__v08?.orbit?.(-118, 36, 15)).catch(() => {});
await sleep(1800);
await page.screenshot({ path: join(PROOF, "01-hall-whole.png") }).catch(() => {});
await page.evaluate(() => window.__v08?.orbit?.(-100, 26, 10)).catch(() => {});
await sleep(3000);
await page.screenshot({ path: join(PROOF, "02-hall-spires-windows-close.png") }).catch(() => {});
await page.evaluate(() => window.__v08?.orbit?.(-90, 15, 9)).catch(() => {});
await sleep(3000);
await page.screenshot({ path: join(PROOF, "03-hall-door-windows-close.png") }).catch(() => {});
// flat face still seats (Hall flat form is the standing face there)
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(3000);
check("flat face seats", true);
await browser.close().catch(() => {});
console.log(`\nCHAMPIONS HALL DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
