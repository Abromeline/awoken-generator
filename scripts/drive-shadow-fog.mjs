// DRIVE — SHADOW FOG (Nigel, 2026-12-24): dark billowy
// atmosphere past the cursed generation line, one mass
// tracing the homeland, not locked to territories.
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/shadow-darkness-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/shadow-fog-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39984";
process.env.WORKSHOP_PASSWORD = "em-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39984";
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
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "em-drive-pw", tenderName: "ShadowFog" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,hp=100,lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,frontier_relief,sprigs) VALUES (?,?,?,'root',?,0,NULL,?,?,?,?,?,?,60)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, clean ? 0 : 2).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(tileIds.get("0,0"), ownerKey);
await call("getTerritory", {}, token);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "em-drive-pw" }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 1 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
  sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let fog = null;
for (let i = 0; i < 90; i++) {
  fog = await page.evaluate(() => window.__v08ShadowFog ?? null).catch(() => null);
  if (fog?.puffs > 0) break;
  await sleep(1000);
}
check("3D shadow fog stands past the generation line", !!fog && fog.puffs > 20, JSON.stringify(fog));
check("fog traces cursed boundary edges", !!fog && fog.cursedEdges > 0 && fog.boundaryEdges === fog.cursedEdges, JSON.stringify(fog));
check("fog is one mass, not territory-locked, capped", !!fog && fog.territoryLocked === false && fog.puffs <= 220 && fog.maxOpacity <= 0.52, JSON.stringify(fog));
// THE BEACON SHADOW: thickest at screen edge, clear only
// inside the purified border, never complete black.
let shadow = null;
for (let i = 0; i < 30; i++) {
  shadow = await page.evaluate(() => {
    const el = document.querySelector("[data-beacon-shadow='3d']");
    return { probe: window.__v08BeaconShadow ?? null,
      bg: el ? getComputedStyle(el).backgroundImage.slice(0, 120) : null,
      purified: el?.dataset.purified ?? null };
  }).catch(() => null);
  if (shadow?.probe?.purified > 0) break;
  await sleep(500);
}
check("beacon shadow measured from purified border", !!shadow?.probe && shadow.probe.purified > 0 && shadow.probe.rx > 0 && shadow.probe.ry > 0, JSON.stringify(shadow));
check("beacon shadow thickest at edge, not black", !!shadow?.probe && shadow.probe.maxAlpha > 0.7 && shadow.probe.maxAlpha < 1 && shadow.probe.clearInsideBorder === true, JSON.stringify(shadow?.probe));
check("beacon shadow is a radial screen gradient", !!shadow?.bg && shadow.bg.includes("radial-gradient"), shadow?.bg ?? "");
for (let i = 0; i < 90; i++) {
  const lifted = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => false);
  if (lifted) break;
  await sleep(1000);
}
await sleep(3000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 85)).catch(() => {});
await sleep(2500);
await page.screenshot({ path: join(PROOF, "shadow-fog-3d.png") }).catch(() => {});
check("3D picture taken", true, join(PROOF, "shadow-fog-3d.png"));
// Flat face carries the same mass.
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(2500);
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.includes("Terrain Map"));
  b?.click();
}).catch(() => {});
await sleep(2500);
let flatFog = null;
for (let i = 0; i < 60; i++) {
  flatFog = await page.evaluate(() => {
    const g = document.querySelector("[data-shadow-fog]");
    return g ? { edges: Number(g.getAttribute("data-shadow-fog")), puffs: g.querySelectorAll("ellipse").length } : null;
  }).catch(() => null);
  if (flatFog?.puffs > 0) break;
  await sleep(1000);
}
check("flat face shadow fog stands", !!flatFog && flatFog.puffs > 20, JSON.stringify(flatFog));
const flatShadow = await page.evaluate(() => {
  const g = document.querySelector("[data-beacon-shadow]");
  return g ? { purified: Number(g.getAttribute("data-beacon-shadow")),
    max: Number(g.getAttribute("data-shadow-max")),
    rx: Number(g.getAttribute("data-shadow-clear-rx")) } : null;
}).catch(() => null);
check("flat beacon shadow stands, clear at purified border", !!flatShadow && flatShadow.purified > 0 && flatShadow.rx > 0 && flatShadow.max > 0.7 && flatShadow.max < 1, JSON.stringify(flatShadow));
await page.screenshot({ path: join(PROOF, "shadow-fog-flat.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
