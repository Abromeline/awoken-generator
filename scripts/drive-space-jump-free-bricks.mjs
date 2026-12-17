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
const PROOF = join(process.env.HOME, "workspace/space-jump-free-bricks-proof-2026-12-17");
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
// Nigel's stand as served 2026-12-17: height 1 ringed by
// height 4-6 and cursed neighbours; only (0,1) and (-1,1)
// open. W walks toward (0,-1) height 4 and refuses.
for (const [q,r,h,c] of [[0,-1,4,0],[-1,0,6,0],[1,0,6,0],[1,-1,0,1],[0,1,1,0],[-1,1,1,0],[-1,-1,6,0],[0,-2,6,0],[-1,-2,6,0],[1,-2,6,0]])
  db.prepare("UPDATE territory_tiles SET height=?, sealed_trays=?, cursed=? WHERE id=?").run(h,Math.max(0,h-1),c,T(q,r));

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

// FREE BRICKS (Nigel, 2026-12-17): empty pool, hand move,
// Tender Terraform lift, and Awokin mining all run, energy 0.
db.prepare("UPDATE tender_resources SET energy=0, regen_at=? WHERE owner_key=?").run(Date.now(), ownerKey);
const energyNow = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
const hand = await call("terraformMoveHex", { fromTileId: T(0,1), fromI: 0, fromJ: 17, toTileId: T(0,1), toI: 2, toJ: 17 }, token);
check("hand move free on empty pool", hand.energySpent === 0 && energyNow() === 0, JSON.stringify(hand.energySpent));
const lift = await call("tenderTerraformLift", { i: 0, j: 17 }, token);
check("Tender Terraform lift free on empty pool", lift.bricks.length > 0 && lift.energySpent === 0 && energyNow() === 0, `bricks=${lift.bricks.length}`);
await call("tenderTerraformDrop", { brickIds: lift.bricks.map(b => b.id), i: 0, j: 17 }, token);
const cols = []; for (const di of [-4,-2,0,2]) for (const dj of [-2,0,2]) cols.push([di,dj]);
await call("terraformMark", { mark: "mine", columns: cols.map(([di,dj]) => ({ tileId: T(0,1), i: di, j: 17+dj })) }, token);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
const tickRes = await call("passiveLivesTick", {}, token);
const mineFlights = (tickRes.telekineticFlights ?? []).filter(f => f.intent === "mine" || f.intent === "raise");
check("Awokin mining flies free on empty pool", mineFlights.length > 0 && energyNow() === 0,
  `flights=${mineFlights.length} energy=${energyNow()} lives=${(tickRes.lives??[]).map(l=>l.intent+"/"+l.phase).join(" ")}`);
db.prepare("UPDATE territory_column_state SET terraform_mark=NULL WHERE owner_key=?").run(ownerKey);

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

const probe = async (label) => {
  const st = await page.evaluate(() => ({
    active: document.activeElement?.className ?? null,
    pos: window.__tenderJump?.pos?.() ?? null,
    glide: (window.__v08?.stats?.()?.glideList ?? []).find(g => g.k === "tender") ?? null,
    stride: window.__v08?.stats?.()?.tenderStride ?? null,
    notice: document.querySelector(".hex-notice p")?.textContent ?? null,
    curtain: !!document.querySelector(".terrain-curtain:not(.lifting)"),
  })).catch(e => ({ err: String(e) }));
  const tile = db.prepare("SELECT tender_tile_id FROM tender_progress WHERE owner_key=?").get(ownerKey)?.tender_tile_id;
  console.log(label, JSON.stringify(st), "dbTile", tile);
  return { ...st, tile };
};
const hold = async (key, ms) => {
  await page.evaluate(() => { window.__rafMode = "auto"; });
  await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); await sleep(600);
};
// SPACE LEAPS IN 3D, fresh entry no click first.
await page.evaluate(() => { window.__rafMode = "auto"; const q = window.__rafQueue.splice(0); for (const cb of q) cb(performance.now()); });
await sleep(800);
const z0 = (await probe("before Space")).glide?.z;
await page.evaluate(() => { window.__hMax = 0; window.__hIv = setInterval(() => {
  window.__hMax = Math.max(window.__hMax, window.__tenderJump?.height?.() ?? 0); }, 16); });
await page.evaluate(() => document.querySelector(".territory-map")?.focus());
await page.keyboard.down("Space");
let zMax = z0, hMax = 0;
for (let i = 0; i < 14; i++) {
  await sleep(60);
  const st = await page.evaluate(() => ({
    h: window.__tenderJump?.height?.() ?? 0,
    airborne: window.__tenderJump?.airborne?.() ?? false,
    z: (window.__v08?.stats?.()?.glideList ?? []).find(g => g.k === "tender")?.z ?? null,
  })).catch(() => ({}));
  if (st.z !== null) zMax = Math.max(zMax, st.z);
  hMax = Math.max(hMax, st.h ?? 0);
}
await page.keyboard.up("Space");
hMax = Math.max(hMax, await page.evaluate(() => { clearInterval(window.__hIv); return window.__hMax; }));
check("Space leaps: jump arc rises", hMax > 5, `hMax=${Math.round(hMax)}`);
check("Space leaps in 3D: figure z rises with arc", zMax > z0 + 0.02, `z ${z0} -> ${zMax}`);
await sleep(1500);
const z1 = (await probe("after landing")).glide?.z;
check("figure lands back", Math.abs(z1 - z0) < 0.35, `z ${z0} -> ${z1}`);
await page.screenshot({ path: join(PROOF, "space-jump-3d.png") }).catch(() => {});
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close().catch(() => {});
process.exit(fail ? 1 : 0);
