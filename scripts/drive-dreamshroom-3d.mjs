// DRIVE — DREAMSHROOM ARRAY (Nigel, 2026-12-25): 2D dreamshrooms
// replaced by array of Blender model, stem height varies/grows,
// stem meets centre of cap underside, cap grows in proportion.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/dreamshroom-3d-proof-2026-12-25");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/dreamshroom-3d-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "dsh-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
// source law pins
const law = readFileSync("client/src/dreamshroomArray.tsx", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const terr = readFileSync("client/src/Territory.tsx", "utf8");
check("one stem per mushroom, centre underside law", law.includes("exactly ONE") && law.includes("CENTRE of the cap underside"));
check("cap grows with stem, tall not giant-capped", law.includes("Math.pow(heightFactor, 0.6)"));
check("one at a time + curved bulb stem law", law.includes("ONE AT") && law.includes("g * n - i") && law.includes("dreamshroomStemRadius") && law.includes("bulbRadius"));
check("flat face draws array, not stage image on wedges", terr.includes("DreamshroomArraySvg seed={b.id}"));
check("true 3D form law, no flat silhouette", law.includes("volumetric-3d") && law.includes("painter-sort") && !law.includes("profile silhouette") && !law.includes("profile projection"));
check("cap peak + tilt + conical gills in law", law.includes("capPeak") && law.includes("gillDepth") && vox.includes("blade fins") && vox.includes("makeRotationY(s.tilt)"));
check("gill outer ring IS cap rim ring, exact edge alignment", law.includes("DREAMSHROOM_GILL_RINGS") && law.includes("[DREAMSHROOM_RIM[0], DREAMSHROOM_RIM[1] / 0.37]") && vox.includes("DREAMSHROOM_GILL_RINGS") && !law.includes("* 0.94") && !vox.includes("* 0.94"));
check("3D wedges + moon shrooms grow arrays", vox.includes("growShroomArray(wx, wy") && vox.includes("growShroomArray(cc.x, cc.y"));
check("cap tilt pivots at attachment hub, stem embeds there", law.includes("DREAMSHROOM_HUB_Z_FRAC") && law.includes("tilt pivots at attachment hub") && vox.includes("topZ + s.capHeight * DREAMSHROOM_HUB_Z_FRAC"));
check("mushrooms saturated cyan, not blue-grey", law.includes("never blue-grey") && vox.includes("#00CFFF") && vox.includes("#00F2FF") && !vox.includes("#2E9FD8"));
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
const claim = (await call("claimTender", { password: "dsh-drive-pw", tenderName: "ShroomDrive" })).data;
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
// six wedges at varied growth + one moon shroom full grown
const cols = db.prepare("PRAGMA table_info(territory_buildings)").all().map(c => c.name);
for (let w = 0; w < 6; w++) {
  const last = now - (w / 5) * 4 * 3600000;
  if (cols.includes("wedge"))
    db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at,ready_at,last_harvest_at,wedge) VALUES (?,?, 'dream-wheat','active',?,?,?,?)")
      .run(ownerKey, T(0, 0), now - 86400000, now - 86400000, last, w);
  else
    db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at,ready_at,last_harvest_at) VALUES (?,?, 'dream-wheat','active',?,?,?)")
      .run(ownerKey, T(0, 0), now - 86400000, now - 86400000, last);
}
db.prepare("INSERT INTO moon_shrooms (owner_key,tile_id,variant,growth,invested,created_at,updated_at) VALUES (?,?,1,1,0,?,?)")
  .run(ownerKey, T(1, 0), now, now);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "dsh-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); sessionStorage.setItem("awokin-construction-disclaimer-seen", "1"); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let census = null;
for (let i = 0; i < 150; i++) {
  census = await page.evaluate(() => window.__v08Dreamshrooms ?? null).catch(() => null);
  if (census && census.count >= 49) break;
  await sleep(1000);
}
for (let i = 0; i < 60; i++) { const lifted = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => false); if (lifted) break; await sleep(1000); }
await sleep(2500);
census = await page.evaluate(() => window.__v08Dreamshrooms ?? null).catch(() => census);
check("3D arrays stand: 6 wedges + moon, 7 each", !!census && census.count >= 49, JSON.stringify(census));
check("stem heights vary within array", !!census && new Set(census.specs.map(s => s.stem)).size >= 5, JSON.stringify(census?.specs));
check("growth sequence one at a time", !!census && census.sequence.every(row => row.filter(v => v > 0 && v < 1).length <= 1) && census.sequence[1][0] === 1 && census.sequence[1][2] === 0, JSON.stringify(census?.sequence));
check("curved stems with bulb", !!census && census.specs.every(s => s.curve > 0.03 && s.bulb > 0.02), JSON.stringify(census?.specs));
check("taller stem variation", !!census && Math.max(...census.specs.map(s=>s.hf)) >= 1.45 && Math.min(...census.specs.map(s=>s.hf)) <= 0.75, JSON.stringify(census?.specs));
check("larger ring, wide sizes, no clump", !!census && census.specs.slice(1).every(s=>Math.hypot(s.dx,s.dy)>=0.9) && Math.max(...census.specs.map(s=>s.hf))/Math.min(...census.specs.map(s=>s.hf))>=2.5, JSON.stringify(census?.specs));
check("cyan gills every mushroom", !!census && census.gills >= 49 && census.specs.every(s => s.gill >= 0.65), JSON.stringify(census?.gills));
check("3D form census: peak/tilt/gill depth/verts", !!census && census.form === "volumetric-3d" && census.specs.every(s => s.peak > 0.05 && s.tilt > 0.05 && s.gillDepth > 0.05 && s.capH > s.cap * 0.7) && census.capVerts > 5000 && census.stemVerts > 5000, JSON.stringify({form:census?.form,capVerts:census?.capVerts,stemVerts:census?.stemVerts}));
await page.evaluate(() => window.__v08?.orbit?.(35, 48, 18)).catch(() => {});
await sleep(2000);
await page.screenshot({ path: join(PROOF, "dreamshroom-array-3d.png") }).catch(() => {});
// flat face
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(3000);
await page.evaluate(() => document.querySelector(".deck-button")?.click()).catch(() => {});
let flat = 0;
for (let i = 0; i < 90; i++) {
  flat = await page.evaluate(() => document.querySelectorAll("[data-dreamshroom-array]").length).catch(() => 0);
  if (flat >= 6) break;
  await sleep(1000);
}
check("flat face arrays on wedges", flat >= 6, `arrays=${flat}`);
const flatForm = await page.evaluate(() => [...document.querySelectorAll("[data-dreamshroom-array]")].map(e => ({ form: e.getAttribute("data-dreamshroom-form"), faces: Number(e.getAttribute("data-dreamshroom-faces")) }))).catch(() => []);
check("flat face volumetric mesh, thousands of shaded faces", flatForm.length >= 6 && flatForm.every(f => f.form === "volumetric-3d" && f.faces > 1500), JSON.stringify(flatForm));
await sleep(1500);
await page.screenshot({ path: join(PROOF, "dreamshroom-array-flat.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nDREAMSHROOM DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
