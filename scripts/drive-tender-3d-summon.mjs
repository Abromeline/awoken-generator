// DRIVE — TENDER IN 3D (Nigel, 2026-12-17: "nothing with
// the tender is working on 3d version so i can summon new
// awokin onto the field"). Fresh entry to /3d, no map click
// first: click the Tender, open his wheel, summon a party
// Awokin onto the field; right-click wheel; WASD stride.
// Run after npm run build:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-tender-3d-summon.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-zoom-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "tender3d-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "drive-tender3d-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/tender-3d-summon-proof-2026-12-17");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log("  PASS", name, detail); }
  else { fail++; console.log("  FAIL", name, detail); }
};

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Tender3D" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key=NULL,lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,NULL,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
function makeAwokin(name, host, pre) {
  blobs.put(`t3d/${pre}.png`, readFileSync(join(ART, host)), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `t3d/${pre}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'root',?,'image/png',?)")
      .run(`${name} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?,?,?, 'tender','Tender3D',?,?)")
    .run(name, name, `t3d/${pre}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
}
// one fielded (so a company can be chosen), one in the party
// unsummoned — the one Nigel must be able to call onto the field
const fieldedId = makeAwokin("Mor-Gul-Dunn", "host-mor-gul-dunn.png", "mgd");
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
  .run(ownerKey, ownerKey, fieldedId, T(-1, 0), now, now, -1, 0);
const partyId = makeAwokin("Azmodundus", "host-azmodundus.png", "az");
db.prepare("INSERT INTO tender_party (owner_key,awakened_id,added_at) VALUES (?,?,?)").run(ownerKey, partyId, now);
console.log(`seeded tender @(0,0) tile=${T(0,0)} fielded=${fieldedId} @(-1,0) party=${partyId} unsummoned`);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;

const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 240)));
page.on("response", async (res) => { if (res.url().includes("summonAwoken")) console.log("[summonAwoken]", res.status(), (await res.text().catch(() => "")).slice(0, 300)); });
await page.evaluateOnNewDocument((tok, wt) => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__rafDone = 0; window.__rafMode = "hold"; window.__rafQueue = [];
  window.requestAnimationFrame = (cb) => {
    if (window.__rafMode === "auto") return raf((t) => { cb(t); window.__rafDone++; });
    window.__rafQueue.push(cb);
    return 999999 + window.__rafQueue.length;
  };
  window.__holdRaf = () => { window.__rafMode = "hold"; };
  window.__stepRaf = (n) => {
    let ran = 0;
    for (let i = 0; i < n; i++) {
      const cbs = window.__rafQueue.splice(0);
      if (!cbs.length) break;
      for (const cb of cbs) { cb(performance.now()); ran++; window.__rafDone++; }
    }
    try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); } catch {}
    return { ran, queued: window.__rafQueue.length, done: window.__rafDone };
  };
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
    document.head.appendChild(st);
  });
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
const stepRaf = async (n) => page.evaluate((k) => window.__stepRaf(k), n).catch(() => null);

await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let stats = null;
for (let i = 0; i < 240; i++) {
  const st = await page.evaluate(() => ({ v08: !!window.__v08, gate: !!document.querySelector(".voxel-seat-gatebox input"),
    stats: window.__v08?.stats?.() ?? null })).catch(e => ({ err: String(e).slice(0, 120) }));
  stats = st.stats ?? null;
  if (stats?.tiles > 0) break;
  if (i === 8 && st.gate) {
    await page.evaluate(() => document.querySelector(".voxel-seat-gatebox input")?.focus());
    await page.keyboard.type(process.env.WORKSHOP_PASSWORD);
    const pt = await page.evaluate(() => { const el = document.querySelector(".voxel-seat-gatebox button"); const r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
    if (pt) await page.mouse.click(pt.x, pt.y);
  }
  await stepRaf(2); await sleep(1000);
}
check("3D seat stands on fresh entry", stats?.tiles > 0, JSON.stringify(stats && { tiles: stats.tiles, figures: stats.figures }));
for (let i = 0; i < 40; i++) {
  stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (stats?.figures >= 2) break;
  await stepRaf(10); await sleep(700);
}
db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
// Nigel's entry: rAF runs free, curtain lifts when land stands
await page.evaluate(() => { window.__rafMode = "auto"; const q = window.__rafQueue.splice(0); for (const cb of q) cb(performance.now()); });
for (let i = 0; i < 90; i++) {
  const st = await page.evaluate(() => ({ curtain: !!document.querySelector(".terrain-curtain:not(.lifting)"),
    stats: window.__v08?.stats?.() ?? null })).catch(() => null);
  if (i % 10 === 0) console.log("curtain wait", i, JSON.stringify(st && { curtain: st.curtain, queued: st.stats?.queued, columns: st.stats?.columns, figures: st.stats?.figures }));
  stats = st?.stats ?? stats;
  if (st && !st.curtain) break;
  await sleep(1000);
}
await page.evaluate(() => window.__holdRaf());
await page.evaluate(() => window.__v08.orbit(35, 42, 74));
await stepRaf(30);
const tenderPt = await page.evaluate(() => {
  const r = document.querySelector(".voxel-land-3d").getBoundingClientRect();
  const p = window.__v08.project(0, 0);
  return p ? { x: p.x + r.left, y: p.y + r.top } : null;
});
console.log("tender tile point", JSON.stringify(tenderPt), "stats", JSON.stringify(stats && { figures: stats.figures, queued: stats.queued, columns: stats.columns, chunks: stats.chunks, glideList: stats.glideList }), "curtain", await page.evaluate(() => !!document.querySelector(".terrain-curtain:not(.lifting)")));

const uiState = () => page.evaluate(() => ({
  lastTap: window.__v08LastTap ?? null,
  controller: !!document.querySelector(".tender-controller"),
  wheel: !!document.querySelector(".gw-wheel"),
  wheelAt: (() => { const el = document.querySelector(".gw-wheel"); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; })(),
  cats: [...document.querySelectorAll(".gw-disc.cat small")].map(e => e.textContent),
  entries: [...document.querySelectorAll(".gw-disc:not(.cat)")].map(e => e.getAttribute("aria-label") || e.textContent.trim().slice(0, 60)),
  notice: [...document.querySelectorAll("*")].filter(e => e.children.length === 0 && /refused|summon|following|energy|stand/i.test(e.textContent || "")).map(e => e.textContent.trim()).slice(0,5),
}));

console.log("element at tender point", JSON.stringify(await page.evaluate((pt) => {
  const el = document.elementFromPoint(pt.x, pt.y - 18);
  return el ? { tag: el.tagName, cls: String(el.className).slice(0,120), text: el.textContent?.trim().slice(0,80) } : null;
}, tenderPt)));
await page.screenshot({ path: join(PROOF, "before-tender-click.png") }).catch(() => {});
// 1. click the Tender himself (a little above his ground)
await page.mouse.click(tenderPt.x, tenderPt.y - 18);
await sleep(600); await stepRaf(8);
let ui = await uiState();
console.log("after Tender click", JSON.stringify(ui));
check("Tender click names the Tender", ui.lastTap?.figure === "tender", JSON.stringify(ui.lastTap));
check("Tender controller pops", ui.controller);

// 2. the ✦ opens his wheel, on screen where it can be used
const starPt = await page.evaluate(() => {
  const el = document.querySelector('[aria-label="Open the Tender\'s wheel"]');
  const r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
});
if (starPt) await page.mouse.click(starPt.x, starPt.y);
await sleep(600); await stepRaf(8);
ui = await uiState();
console.log("after ✦", JSON.stringify(ui));
check("wheel blooms", ui.wheel);
check("wheel on screen", ui.wheelAt && ui.wheelAt.x > -80 && ui.wheelAt.y > -80 && ui.wheelAt.x < 1024 && ui.wheelAt.y < 680, JSON.stringify(ui.wheelAt));
await page.screenshot({ path: join(PROOF, "tender-wheel-3d.png") }).catch(() => {});

// 3. Awoken branch -> summon the party Awokin onto the field
const awokenCat = await page.evaluate(() => {
  const el = [...document.querySelectorAll(".gw-disc.cat")].find(e => e.textContent.includes("Awoken"));
  const r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
});
console.log("Awoken branch point", JSON.stringify(awokenCat));
if (awokenCat) await page.mouse.click(awokenCat.x, awokenCat.y);
await sleep(600); await stepRaf(8);
ui = await uiState();
console.log("Awoken branch", JSON.stringify(ui));
const summonPt = await page.evaluate((name) => {
  const el = [...document.querySelectorAll(".gw-disc:not(.cat)")].find(e => (e.getAttribute("aria-label") || e.textContent).includes(name));
  const r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}, "Azmodundus");
console.log("summon entry point", JSON.stringify(summonPt));
check("party Awokin offered for summon", !!summonPt);
// the cast can falter on its roll — Nigel would cast again
for (let attempt = 0; attempt < 8; attempt++) {
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  if (attempt > 0) {
    const gp = await page.evaluate(() => {
      const r = document.querySelector(".voxel-land-3d").getBoundingClientRect();
      const p = window.__v08.project(1, 1);
      return p ? { x: p.x + r.left, y: p.y + r.top } : null;
    });
    await page.mouse.click(gp.x, gp.y, { button: "right" }); await sleep(500);
    const cat = await page.evaluate(() => {
      const el = [...document.querySelectorAll(".gw-disc.cat")].find(e => e.textContent.includes("Awoken"));
      const r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    });
    if (cat) await page.mouse.click(cat.x, cat.y);
    await sleep(500);
  }
  const pt = attempt === 0 ? summonPt : await page.evaluate((name) => {
    const el = [...document.querySelectorAll(".gw-disc:not(.cat)")].find(e => (e.getAttribute("aria-label") || e.textContent).includes(name));
    const r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, "Azmodundus");
  if (!pt) break;
  await page.mouse.click(pt.x, pt.y);
  await sleep(1200); await stepRaf(8);
  if (db.prepare("SELECT tile_id FROM field_placements WHERE owner_key=? AND awakened_id=?").get(ownerKey, partyId)) break;
}
const placed = db.prepare("SELECT tile_id FROM field_placements WHERE owner_key=? AND awakened_id=?").get(ownerKey, partyId);
ui = await uiState();
console.log("after summon click", JSON.stringify(ui), "placement", JSON.stringify(placed));
check("summoned onto the field", !!placed, JSON.stringify(placed));

// 4. right-click open ground opens the wheel (nothing chosen)
await page.keyboard.press("Escape").catch(() => {});
const groundPt = await page.evaluate(() => {
  const r = document.querySelector(".voxel-land-3d").getBoundingClientRect();
  const p = window.__v08.project(1, 1);
  return p ? { x: p.x + r.left, y: p.y + r.top } : null;
});
await page.mouse.click(groundPt.x, groundPt.y, { button: "right" });
await sleep(600); await stepRaf(8);
ui = await uiState();
console.log("after right-click ground", JSON.stringify(ui));
check("right-click opens Tender wheel", ui.wheel);
await page.keyboard.press("Escape").catch(() => {});

// 5. WASD stride from fresh entry (no map click first beyond above)
const before = db.prepare("SELECT tender_tile_id FROM tender_progress WHERE owner_key=?").get(ownerKey)?.tender_tile_id;
await page.evaluate(() => { window.__rafMode = "auto"; });
await page.keyboard.down("KeyW"); await sleep(2500); await page.keyboard.up("KeyW");
await sleep(1200);
const after = db.prepare("SELECT tender_tile_id FROM tender_progress WHERE owner_key=?").get(ownerKey)?.tender_tile_id;
console.log("WASD tender tile", before, "->", after);
check("WASD walks the Tender", after !== before, `${before} -> ${after}`);

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close().catch(() => {});
process.exit(fail ? 1 : 0);
