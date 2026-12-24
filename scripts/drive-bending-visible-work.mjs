// DRIVE — BENDING VISIBLE WORK (Nigel's photo, 2026-12-24):
// no idle/defend orbit pose; landed bending effects
// served as bend-work events drawn where they landed. Stone guard brick = one map brick;
// tide orb/wave reckon from drawn volume, capped;
// defend bending writes the world stores (bank/sprigs/
// vine hold/imbued fire) on cooldown, never on cursed
// ground. Run after build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import ts from "typescript";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

// ── scale reckoning, run for real ──
const load = (file, deps = {}) => {
  const src = readFileSync(file, "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", js)(mod, mod.exports,
    (id) => deps[id] ?? (() => { throw new Error("dep " + id); })());
  return mod.exports;
};
const matter = load("client/src/matterFx.ts");
const bend = load("client/src/elementalBendingFx.ts", { "./matterFx": matter });
const PRISM_R = (8.05 / 17) / Math.sqrt(3);
check("stone guard brick is one map brick (radius)", Math.abs(bend.BEND_STONE_BRICK_R - PRISM_R) < 1e-9,
  `r=${bend.BEND_STONE_BRICK_R.toFixed(4)} vs map ${PRISM_R.toFixed(4)} (was 0.78, 2.85x)`);
check("body sizes under figure height", Object.values(bend.BEND_BODY_SIZE).every(s => s < 1.0),
  JSON.stringify(bend.BEND_BODY_SIZE));
check("no idle pose: wander/null intent draws nothing",
  bend.bendMode("stone", "wander", false) === null && bend.bendMode("fire", null, false) === null &&
  bend.bendMode("root", "wander", true) === null);
check("no defend pose: foe near alone draws nothing",
  bend.bendMode("stone", "wander", true) === null && bend.bendMode("sky", "purify", true) === null);
check("work whim still bends, matched by element",
  bend.bendMode("stone", "bend-stone", false) === "work" && bend.bendMode("root", "plant", false) === "work" &&
  bend.bendMode("fire", "imbue", false) === "work" && bend.bendMode("sky", "bend-sky", false) === "work" &&
  bend.bendMode("stone", "plant", false) === null);
check("orb radius from volume, capped",
  bend.tideOrbRadius(2) < bend.tideOrbRadius(20) && bend.tideOrbRadius(10000) === 1.5,
  `v2=${bend.tideOrbRadius(2).toFixed(2)} v20=${bend.tideOrbRadius(20).toFixed(2)} cap=${bend.tideOrbRadius(10000)}`);
const wd = bend.tideWaveDims(3);
check("wave dims capped", wd.halfW <= 5.5 && wd.h <= 4.2, JSON.stringify(wd));

// ── source pins: no facade roads remain ──
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const bendBlock = vox.slice(vox.indexOf("function advanceBending"), vox.indexOf("function hexBrickGeometry"));
check("stone body uses carried-brick road (addPrism PRISM_R rock skin)",
  bendBlock.includes("addPrism(topB, topB, 0, 0, 1, PRISM_R, MATTER.rock.span)"));
check("no scaled meteor geometry / conjured cluster scale",
  !bendBlock.includes("hexBrickGeometry") && !bendBlock.includes("setScalar(0.52)") &&
  !bendBlock.includes("? 3.1 : 2.5"));
check("sky vortex is particles, no tinted shard stand-in",
  bendBlock.includes('w.el === "sky"') && !bendBlock.includes("rt.shardTex"));
check("tide orb/wave use volume reckoning",
  vox.includes("tideOrbRadius(b.volume)") && vox.includes("tideWaveDims(b.size)") &&
  !vox.includes("const r = 1.5 * b.size") && !vox.includes("const W = 7 * b.size"));
const srv = readFileSync("server/src/actions.ts", "utf8");
check("defend bending wired into landed strike",
  srv.includes("else bendElementDefend(ownerKey, f, target, tNow)"));
check("landed effects record bend-work events, both faces draw them",
  srv.includes("recordBendWork(ownerKey") && srv.includes("bendWork: recentBendWork(ownerKey)") &&
  vox.includes("syncBendWork(rt, p)") &&
  readFileSync("client/src/Territory.tsx", "utf8").includes("data-bend-work"));
check("tide ribbons no longer pose on wander",
  !vox.includes('["bend", "rain", "wander"]') &&
  !readFileSync("client/src/Territory.tsx", "utf8").includes('["bend", "rain", "wander"]'));
check("work whims still write world stores",
  srv.includes("c.bank[el] = Math.min(RISE_PER_ELEMENT_POINTS") &&
  srv.includes('l.intent === "plant"') && srv.includes('l.intent === "imbue"') &&
  srv.includes("bendTideWater(ownerKey, f, target, tNow)"));

// ── server integration: defend bending writes the world ──
const PROOF = join(process.env.HOME, "workspace/bending-visible-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/bending-visible-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "bending-visible-pw";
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
const claim = (await call("claimTender", { password: "bending-visible-pw", tenderName: "BendingVisibleDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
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
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',3,10,'stone',?,'image/png',?)")
    .run(`BA ${cat}`, cat, `ba/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `BA ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "stone" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Bender','Bender','ba/one.png',?,'tender','BendingVisibleDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
const placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now).lastInsertRowid);
await call("getTerritory", {}, token);

const t0 = Date.now();
const stone = actions.bendElementDefend(ownerKey,
  { awakenedId, dominant: "stone", tileId: T(0, 0), q: 0, r: 0 }, { heldUntil: 0, dead: false }, t0);
check("stone defend raises the bending wall (Nigel 2026-12-23)",
  stone?.wall?.raised >= 3 && stone?.laid === stone?.wall?.raised,
  JSON.stringify(stone?.wall && { width: stone.wall.width, raised: stone.wall.raised }));
const again = actions.bendElementDefend(ownerKey,
  { awakenedId, dominant: "stone", tileId: T(0, 0), q: 0, r: 0 }, { heldUntil: 0, dead: false }, t0 + 1000);
check("defend bending cooldown holds", again === null);
const sky = actions.bendElementDefend(ownerKey,
  { awakenedId: awakenedId + 1, dominant: "sky", tileId: T(0, 0), q: 0, r: 0 }, { heldUntil: 0, dead: false }, t0);
const bankSky = db.prepare("SELECT bank_sky AS b FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=0 AND col_j=0").get(ownerKey, T(0, 0))?.b;
check("sky defend lays column bank", sky?.laid === 1 && bankSky === 1, `bank=${bankSky}`);
const foe = { heldUntil: 0, dead: false };
const root = actions.bendElementDefend(ownerKey,
  { awakenedId: awakenedId + 2, dominant: "root", tileId: T(0, 0), q: 0, r: 0 }, foe, t0);
const sprigs = db.prepare("SELECT sprigs FROM territory_tiles WHERE id=?").get(T(0, 0)).sprigs;
check("root defend thickens sprigs + vine holds foe",
  root?.laid === 2 && sprigs === 12 && foe.heldUntil === t0 + 1500, `sprigs=${sprigs} held=${foe.heldUntil - t0}ms`);
const fire = actions.bendElementDefend(ownerKey,
  { awakenedId: awakenedId + 3, dominant: "fire", tileId: T(0, 0), q: 0, r: 0 }, { heldUntil: 0, dead: false }, t0);
const imbued = db.prepare("SELECT imbued_fire AS v FROM territory_tiles WHERE id=?").get(T(0, 0)).v;
check("fire defend lays imbued fire", fire?.laid === 1 && imbued === 1, `imbued=${imbued}`);
const bw = actions.recentBendWork(ownerKey);
check("defend effects served as bend-work events at landed columns",
  bw.length >= 4 && bw.some(e => e.element === "stone" && e.kind === "defend" && e.columns.length >= 3) &&
  bw.some(e => e.element === "sky" && e.columns.length === 1) &&
  bw.some(e => e.element === "root") && bw.some(e => e.element === "fire"),
  JSON.stringify(bw.map(e => [e.element, e.kind, e.columns.length, e.laid])));
const served = (await call("getTerritory", {}, token)).data;
check("getTerritory serves bendWork", Array.isArray(served.bendWork) && served.bendWork.length >= 4,
  `n=${served.bendWork?.length}`);
db.prepare("UPDATE territory_tiles SET cursed=1 WHERE id=?").run(T(1, 0));
const cursed = actions.bendElementDefend(ownerKey,
  { awakenedId: awakenedId + 4, dominant: "stone", tileId: T(1, 0), q: 1, r: 0 }, { heldUntil: 0, dead: false }, t0);
check("no defend bending on cursed ground", cursed === null);
check("tide not claimed by elemental rider",
  actions.bendElementDefend(ownerKey, { awakenedId: awakenedId + 5, dominant: "tide", tileId: T(0, 0), q: 0, r: 0 }, {}, t0) === null);

// ── picture: stone bending at exact scale in the seat ──
db.prepare(`INSERT INTO passive_lives (owner_key,placement_id,awakened_id,intent,phase,carried,from_q,from_r,from_z,to_q,to_r,to_z,started_at,ends_at)
  VALUES (?,?,?,'wander','wander',0,0,0,2,0,0,2,?,?) ON CONFLICT(owner_key,placement_id) DO UPDATE SET intent='wander',phase='wander',ends_at=excluded.ends_at`)
  .run(ownerKey, placementId, awakenedId, Date.now(), Date.now() + 600000);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "bending-visible-pw" }) }).then(r => r.json());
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
await page.evaluate(() => window.__v08?.orbit?.(35, 28, 15)).catch(() => {});
await sleep(2500);
await page.mouse.click(512, 505).catch(() => {});
await page.keyboard.press("Escape").catch(() => {});
await sleep(1500);
const idleCensus = await page.evaluate(() => window.__v08Bending ?? null).catch(() => null);
check("idle/wander Awokin wears no orbit pose in the seat",
  !idleCensus || idleCensus.awokin === 0, JSON.stringify(idleCensus));
await page.screenshot({ path: join(PROOF, "idle-no-orbit-pose.png") }).catch(() => {});
// fresh landed effect while watching: root defend on a new id
actions.bendElementDefend(ownerKey,
  { awakenedId: awakenedId + 9, dominant: "root", tileId: T(0, 0), q: 0, r: 0 },
  { heldUntil: 0, dead: false }, Date.now());
let bwCensus = null;
for (let i = 0; i < 90; i++) {
  bwCensus = await page.evaluate(() => window.__v08BendWork ?? null).catch(() => null);
  if (bwCensus?.element === "root") break;
  await sleep(1000);
}
console.log("  bendWork census", JSON.stringify(bwCensus));
check("seat draws landed bend work where it landed",
  !!bwCensus && bwCensus.element === "root" && bwCensus.kind === "defend",
  JSON.stringify(bwCensus));
await page.screenshot({ path: join(PROOF, "bend-work-landed.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nBENDING VISIBLE WORK DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
