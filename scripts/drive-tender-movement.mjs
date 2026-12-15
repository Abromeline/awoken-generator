// drive-wasd-tender — WASD WALKS THE TENDER, driven in the real
// /3d seat (Nigel, 2026-12-10). Boots the real built server on a
// scratch DATA_DIR and the real built client in headless Chrome
// (SwiftShader), seeds a tiny clean disc with three Awokin, and
// drives REAL mouse buttons (left / middle / right), the wheel,
// WASD, the compass buttons and real touchscreen touches:
//   1. an empty left-drag band changes nothing;
//   2. an unarmed right-drag is spent (camera unmoved, no wheel);
//   3. a left-drag band draws .voxel-band mid-drag, and its
//      release chooses the three Awokin drawn inside it
//      (window.__v08LastBand), opens the company orders wheel
//      (March/Defend/Follow) at the release, camera unmoved;
//   4. the wheel's backdrop closes it KEEPING the selection —
//      proven by an unmoved right-click on the ground marching
//      the whole company at once (field_placements march_path /
//      march_since / march_ends in the DB);
//   5. March armed from the wheel, a right-drag draws
//      .voxel-march-line with one .voxel-blip per company member,
//      and the release fires the line march — free standing
//      points (march_pos_q/r) spread evenly along the line;
//   6. middle-drag orbits, wheel zooms, WASD moves the view,
//      the compass moves the 3D camera (window.__v08.camera());
//   7. a plain left tap still taps (orb card);
//   8. touch: a drag beginning on my own Awokin draws the band,
//      a drag from empty ground orbits.
// The three Awokin are Nigel's REAL art (Mor-Gul-Dunn, Azmodundus,
// Child of Time layered pieces from the podcast proof shelf);
// never stand-ins (Nigel, 2026-12-10).
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-voxel-mouse-law.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/tender-movement-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39995";
process.env.WORKSHOP_PASSWORD = "mouse-law-" + randomBytes(12).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const PROOF = join(process.env.HOME, "workspace/tender-movement-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const SESSION_T0 = Date.now();
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`[t+${((Date.now()-SESSION_T0)/1000).toFixed(1)}s] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  —  " + detail : ""}`);
  return !!ok;
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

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
// ── seed: radius-3 disc, clean to radius 2, cursed rim (not
// drawn in 3D), lighthouse lit, three Awokin west, Tender centre
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Mouse Law Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key=NULL,lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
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
const COMPANY = [
  { name: "Mor-Gul-Dunn", q: -2, r: 0,  host: "host-mor-gul-dunn.png", pre: "mgd" },
  { name: "Azmodundus",   q: -1, r: -1, host: "host-azmodundus.png", pre: "az" },
  { name: "Child of Time",q: -1, r: 1,  host: "host-child-of-time.png", pre: "cot" },
];
for (const [n, c] of COMPANY.entries()) {
  const png = readFileSync(join(ART, c.host));
  blobs.put(`mouselaw/aw${n}.png`, png, "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `mouselaw/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'root',?,'image/png',?)")
      .run(`Mouse ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Mouse ${n} ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "root" });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?,?,?, 'tender','Mouse Law Tender',?,?)")
    .run(c.name, c.name, `mouselaw/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
}
console.log("seeded company", COMPANY.map(c => `${c.name} id=${c.id} @(${c.q},${c.r}) tile=${T(c.q, c.r)}`).join("; "),
  `| tender @(0,0) tile=${T(0,0)} | dest (2,0) tile=${T(2,0)} | line (2,-2) tile=${T(2,-2)} -> (0,2) tile=${T(0,2)}`);

function restoreLand() {
  for (const [k, id] of tileIds) {
    const [q, r] = k.split(",").map(Number);
    const clean = hd(q, r) <= 2;
    db.prepare("UPDATE territory_tiles SET cursed=?,sealed_trays=? WHERE id=?").run(clean ? 0 : 1, clean ? 1 : 0, id);
  }
  for (const t of ["homeland_wanderers", "incursion_columns"]) {
    try { db.prepare(`DELETE FROM ${t} WHERE owner_key=?`).run(ownerKey); } catch { /* table may not exist */ }
  }
  for (const c of COMPANY) {
    db.prepare(`UPDATE field_placements SET tile_id=?, pos_q=?, pos_r=?, march_path=NULL, march_since=NULL,
      march_ends=NULL, march_goal=NULL, march_pos_q=NULL, march_pos_r=NULL, patrol_path=NULL,
      patrol_since=NULL, patrol_pos_q=NULL, patrol_pos_r=NULL, follow=0
      WHERE owner_key=? AND awakened_id=?`).run(T(c.q, c.r), c.q, c.r, ownerKey, c.id);
  }
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE tender_progress SET tender_tile_id=?, lighthouse_lit=1, protection_bank_ms=1800000 WHERE owner_key=?").run(T(0, 0), ownerKey);
}
const placementRows = () => db.prepare(
  `SELECT fp.awakened_id AS id, fp.tile_id AS tileId, t.q, t.r, fp.pos_q AS posQ, fp.pos_r AS posR,
          fp.march_path AS marchPath, fp.march_since AS marchSince, fp.march_ends AS marchEnds,
          fp.march_pos_q AS marchPosQ, fp.march_pos_r AS marchPosR
   FROM field_placements fp JOIN territory_tiles t ON t.id=fp.tile_id
   WHERE fp.owner_key=? ORDER BY fp.awakened_id`).all(ownerKey);
async function pollMarch(want, ms = 25000) {
  const t0 = Date.now();
  let rows = placementRows();
  while (Date.now() - t0 < ms) {
    rows = placementRows();
    if (rows.filter(r => r.marchPath).length >= want) break;
    if (rows.filter(r => r.marchPath || !COMPANY.some(c => c.id === r.id && c.q === r.q && c.r === r.r)).length >= want) break;
    await sleep(250);
  }
  return rows;
}
const rowText = (r) => `id=${r.id} tile=${r.tileId}(${r.q},${r.r}) pos=(${r.posQ},${r.posR}) march_path=${r.marchPath} since=${r.marchSince} ends=${r.marchEnds} march_pos=(${r.marchPosQ},${r.marchPosR})`;

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
// ── browser ────────────────────────────────────────────────
console.log("launching browser", new Date().toISOString());
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
// SwiftShader shades every made-sky pixel on CPU, and a
// free-running rAF builds a backlog that hangs CDP (2026-12-10
// runs p1/p1b/p1c). The proven gated technique
// (voxel-skybox-proof/made-rich/forward/capture-gated.mjs):
// load at 160x90 and step frames by hand with gl.finish().
// Auto-until-it-stands still hung here (run-gated-p1: one CDP
// evaluate never returned in 30 min), so rAF is held from the
// first document and the poll itself steps two frames a turn. Unlike the sky
// capture the clock is NOT frozen: marches, glides and the
// build queue's 7ms deadline need real time (dt caps at 0.1s
// a frame in the loop). Pixel ratio is read ONCE at mount
// (VoxelLand3D setPixelRatio), so the load viewport must carry
// the low DPR or the canvas never shrinks: 0.25 throughout
// (0.5 still wedged the renderer main thread for 15+ min on
// the resize to 1024, run-gated-p1d — CSS animation/compositor
// raster, not rAF), pictures at CSS 1024x680 / DPR 0.5
// (512x340 png, canvas internally 256 wide, upscaled).
// Device proof this is not.
// NO RESIZES AT ALL: the renderer main thread profiles 86%
// idle yet CDP evaluates after a viewport resize take minutes
// (run-gated-p1d/e, run-profile2) — the wedge is the resize/
// compositor, not JS or rAF. Load at the working size with
// rAF already held, and never change it.
let TARGET_VP = { width: 1024, height: 680, deviceScaleFactor: 0.5,
  ...((process.env.MOUSE_LAW_PHASES ?? "").split(",").includes("4") && !(process.env.MOUSE_LAW_PHASES ?? "").split(",").some(x => x !== "4") ? { hasTouch: true } : {}) };
await page.setViewport(TARGET_VP);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 240)));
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
  // drive-only: CSS animation/transition/backdrop blur off.
  // At 1024 the CPU compositor wedges CDP evaluates for minutes
  // (main thread 86% idle, run-profile2); the seat, its code
  // and its input paths are untouched, pictures are stills.
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
    document.head.appendChild(st);
  });
  window.__finishGl = () => { try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); return true; } catch { return false; } };
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
const lap = (m) => console.log(`[t+${((Date.now()-SESSION_T0)/1000).toFixed(1)}s] ${m}`);
async function stepRaf(n, label = "") {
  const t0 = Date.now();
  lap(`stepRaf(${n})${label ? " " + label : ""} ...`);
  const r = await page.evaluate((k) => window.__stepRaf(k), n);
  lap(`stepRaf(${n})${label ? " " + label : ""} ${JSON.stringify(r)} in ${((Date.now()-t0)/1000).toFixed(1)}s`);
  return r;
}
const energyNow = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey)?.energy;
setInterval(() => lap(`heartbeat energy=${energyNow()}`), 30000);

const cam = () => page.evaluate(() => window.__v08.camera());
// Puppeteer's element click waits for a stable box ON rAF, which
// is held — it hangs forever (run-gated-p1b, tutorial dismiss).
// Real coordinate mouse clicks only.
async function clickSelector(sel) {
  const pt = await page.evaluate((q) => {
    const el = document.querySelector(q); if (!el) return null;
    const r = el.getBoundingClientRect();
    // the centre may sit under another card (the beacon pill
    // covers compass zoom-in's centre at 1024, run-gated-p3):
    // click a point of the button the hand can actually reach
    for (let fy = 0.5; fy >= 0; fy -= 0.125) for (const yy of [fy, 1 - fy])
      for (let fx = 0.5; fx >= 0; fx -= 0.125) for (const xx of [fx, 1 - fx]) {
        const x = r.left + r.width * xx, y = r.top + r.height * yy;
        const hit = document.elementFromPoint(x, y);
        if (hit === el || el.contains(hit)) return { x, y, w: r.width, h: r.height };
      }
    const c = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
    return { x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height,
      coveredBy: c ? `${c.tagName}.${c.className}` : "none" };
  }, sel);
  lap(`clickSelector ${sel} -> ${JSON.stringify(pt)}`);
  if (!pt || !pt.w) return false;
  await page.mouse.click(pt.x, pt.y);
  return true;
}
async function settle() {
  // camera damping is frame-based (k=0.14): step gated frames
  // in batches at the one working size (no resizes, see above)
  let c = await cam();
  for (let batch = 0; batch < 14; batch++) {
    await stepRaf(15, `settle batch ${batch}`);
    c = await cam();
    const d = Math.abs(c.cam.az - c.goal.az) + Math.abs(c.cam.el - c.goal.el)
      + Math.abs(c.cam.radius - c.goal.radius) / 50
      + Math.abs(c.cam.tx - c.goal.tx) / 50 + Math.abs(c.cam.ty - c.goal.ty) / 50;
    if (d < 0.012) break;
  }
  return cam();
}
async function openSeat(label) {
  lap(`[${label}] goto`);
  await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(e => console.log(`[${label}] goto slow:`, String(e).slice(0,90)));
  let stats = null;
  for (let i = 0; i < 240; i++) {
    const st = await page.evaluate(() => ({ v08: !!window.__v08, queue: window.__rafQueue?.length, done: window.__rafDone,
      gate: !!document.querySelector(".voxel-seat-gatebox input"), stats: window.__v08?.stats?.() ?? window.__v08Stats ?? null })).catch(e => ({ err: String(e).slice(0,120) }));
    stats = st.stats ?? null;
    if (i % 5 === 0 || st.v08) lap(`[${label}] poll ${i} ${JSON.stringify(st)}`);
    if (stats?.tiles > 0) break;
    if (i === 8 && st.gate) { // pre-unlocked token should pass; gate only if it truly stands
      await page.evaluate(() => document.querySelector(".voxel-seat-gatebox input")?.focus());
      await page.keyboard.type(process.env.WORKSHOP_PASSWORD);
      await clickSelector(".voxel-seat-gatebox button");
    }
    await stepRaf(2, `${label} load poll ${i}`);
    await sleep(1000);
  }
  if (!stats?.tiles) throw new Error(`seat never stood (${label})`);
  // hold the moment it stands, drain SwiftShader, then step the
  // build queue dry by hand at the small size
  await page.evaluate(() => window.__holdRaf());
  await sleep(1000);
  lap(`[${label}] rAF held; finishGl=${await page.evaluate(() => window.__finishGl())}`);
  for (let i = 0; i < 40; i++) {
    stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
    if (stats?.columns > 0 && stats.queued === 0 && stats.figures >= 4) break;
    await stepRaf(10, `${label} build`);
    await sleep(700); // server/React updates continue while gated
  }
  // the war drains the scratch purse while SwiftShader loads
  // (900 -> 16 in the hung run); refill the seeded 900
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  lap(`[${label}] stats ${JSON.stringify(stats)} energy refilled=${energyNow()}`);
  lap(`[${label}] dismissing tutorial`);
  // dismiss tutorial whisper cards with their own close buttons
  for (let i = 0; i < 4; i++) {
    if (!(await clickSelector(".margin-guide-dismiss"))) break;
    await sleep(500);
  }
  lap(`[${label}] tutorial dismissed; orbiting`);
  await page.evaluate(() => window.__v08.orbit(35, 42, 74));
  const c = await settle();
  console.log(`[${label}] camera goal`, JSON.stringify(c.goal), "cam", JSON.stringify(c.cam));
  // figures must be drawn before any hand is laid on them
  for (let i = 0; i < 30; i++) {
    const figs = await figurePoints();
    if (figs.every(f => f.feet && f.mid)) { lap(`[${label}] figures ${JSON.stringify(figs)}`); return; }
    await sleep(1000); await stepRaf(1, `${label} figures`);
  }
  throw new Error("figures never projected");
}
// host-relative projections -> client points
async function hostRect() {
  return page.evaluate(() => {
    const r = document.querySelector(".voxel-land-3d").getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
}
async function figurePoints() {
  return page.evaluate((ids) => {
    const r = document.querySelector(".voxel-land-3d").getBoundingClientRect();
    const add = (p) => p ? { x: p.x + r.left, y: p.y + r.top } : null;
    return ids.map(id => {
      const f = window.__v08.projectFigure(id);
      return { id, feet: add(f?.feet), mid: add(f?.mid) };
    });
  }, COMPANY.map(c => c.id));
}
async function tilePoint(q, r) {
  return page.evaluate((qq, rr) => {
    const rect = document.querySelector(".voxel-land-3d").getBoundingClientRect();
    const p = window.__v08.project(qq, rr);
    return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
  }, q, r);
}
const atPoint = (x, y) => page.evaluate((xx, yy) => {
  const el = document.elementFromPoint(xx, yy);
  return el ? `${el.tagName.toLowerCase()}.${(el.className?.baseVal ?? el.className ?? "").toString().split(" ").join(".")}` : "none";
}, x, y);
async function canvasPointNear(x, y, label) {
  // the hand must land on the seat itself, not an overlay
  const what = await atPoint(x, y);
  console.log(`  point ${label} (${Math.round(x)},${Math.round(y)}) -> ${what}`);
  return /canvas|voxel-land-3d/.test(what);
}
async function safeSkyPoint(avoid) {
  // scan for a seat point far from every figure (empty ground/sky)
  return page.evaluate((pts) => {
    for (let y = 120; y < innerHeight - 40; y += 30) for (let x = 140; x < innerWidth - 160; x += 30) {
      const el = document.elementFromPoint(x, y);
      if (!el || !(el.tagName === "CANVAS" || el.classList?.contains("voxel-land-3d"))) continue;
      if (pts.every(p => Math.hypot(p.x - x, p.y - y) > 190)) return { x, y };
    }
    return null;
  }, avoid);
}
async function dragMouse(a, b, button, steps = 5, midHook = null) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button });
  if (midHook) {
    await page.mouse.move(a.x + (b.x - a.x) * 0.55, a.y + (b.y - a.y) * 0.55, { steps: Math.ceil(steps / 2) });
    await sleep(500);
    await midHook();
  }
  await page.mouse.move(b.x, b.y, { steps });
  await sleep(400);
}
async function shot(name) {
  // one gated frame so rings/land are current, then DPR 0.5 for
  // the picture only (CSS size unchanged; canvas stays 256 wide)
  await stepRaf(1, `shot ${name}`);
  await page.screenshot({ path: join(PROOF, name), timeout: 300000 });
  lap(`wrote ${name}`);
}
const wheelState = () => page.evaluate(() => ({
  wheel: !!document.querySelector(".gw-wheel"),
  caption: document.querySelector(".gw-caption")?.textContent ?? null,
  discs: [...document.querySelectorAll(".gw-wheel .gw-disc")].map(d => d.getAttribute("aria-label")),
  notice: document.querySelector(".hex-notice")?.textContent ?? null,
}));
async function closeWheelByBackdrop() {
  const pt = await page.evaluate(() => {
    for (let y = 90; y < innerHeight - 20; y += 24) for (let x = 40; x < innerWidth - 20; x += 24) {
      const el = document.elementFromPoint(x, y);
      if (el?.classList?.contains("gw-catch")) return { x, y };
    }
    return null;
  });
  if (!pt) throw new Error("no .gw-catch backdrop point found");
  console.log("  backdrop click at", pt);
  await page.mouse.click(pt.x, pt.y);
  await sleep(600);
}
async function bandAllThree(picture) {
  const figs = await figurePoints();
  const pts = figs.flatMap(f => [f.feet, f.mid]);
  const a = { x: Math.min(...pts.map(p => p.x)) - 55, y: Math.min(...pts.map(p => p.y)) - 45 };
  const b = { x: Math.max(...pts.map(p => p.x)) + 95, y: Math.max(...pts.map(p => p.y)) + 65 };
  console.log("  band", JSON.stringify({ a, b, figs }));
  await canvasPointNear(a.x, a.y, "band start");
  let mid = null;
  await dragMouse(a, b, "left", 5, async () => {
    // finish the drag first for the picture? No: picture is taken
    // by the caller hook below at full stretch. Here just read.
    mid = await page.evaluate(() => {
      const r = document.querySelector(".voxel-band rect");
      return r ? { x: +r.getAttribute("x"), y: +r.getAttribute("y"), w: +r.getAttribute("width"), h: +r.getAttribute("height") } : null;
    });
  });
  const full = await page.evaluate(() => {
    const r = document.querySelector(".voxel-band rect");
    return r ? { x: +r.getAttribute("x"), y: +r.getAttribute("y"), w: +r.getAttribute("width"), h: +r.getAttribute("height") } : null;
  });
  if (picture) await shot(picture);
  await page.mouse.up({ button: "left" });
  await sleep(900);
  return { a, b, figs, mid, full };
}

try {
  restoreLand();
  await openSeat("move");
  const tenderState = () => page.evaluate(() => ({
    anchor: window.__tenderJump?.anchor?.() ?? null,
    pos: window.__tenderJump?.pos?.() ?? null,
    stride: window.__v08Stats?.tenderStride ?? null,
    active: document.activeElement ? `${document.activeElement.tagName}.${document.activeElement.className}` : null,
  }));
  const dist = (a, b) => (a?.pos && b?.pos ? Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y) : 0);
  async function holdKey(key, ms) {
    await page.keyboard.down(key);
    await sleep(ms);
    const mid = await tenderState();
    await page.keyboard.up(key);
    await sleep(600);
    return mid;
  }
  const before = await tenderState();
  console.log("  before", JSON.stringify(before));
  check("tender stands before WASD", before.pos && before.anchor === T(0,0), JSON.stringify(before));

  // 1. WASD by default, no click first (focus as the seat stands)
  await holdKey("w", 3500);
  const afterW = await tenderState();
  console.log("  after W", JSON.stringify(afterW), "moved", dist(before, afterW));
  check("WASD moves the Tender body (default focus)", dist(before, afterW) > 8,
    `moved=${dist(before, afterW).toFixed(1)}px anchor ${before.anchor}->${afterW.anchor} active=${afterW.active}`);
  // no snap-back after server reads land
  await sleep(6000);
  const settled = await tenderState();
  check("no snap-back after server reads", dist(afterW, settled) < 3,
    `drift=${dist(afterW, settled).toFixed(1)}px anchor=${settled.anchor}`);
  const dbTile = db.prepare("SELECT tender_tile_id AS id FROM tender_progress WHERE owner_key=?").get(ownerKey)?.id;
  check("server anchor follows the walk", dbTile === settled.anchor, `db=${dbTile} anchor=${settled.anchor}`);

  // 2. Arrows move the view, not the Tender
  const camBefore = (await cam()).goal;
  const preArrow = await tenderState();
  await holdKey("ArrowUp", 900);
  const postArrow = await tenderState();
  const camArrow = (await cam()).goal;
  check("arrows move the view", Math.hypot(camArrow.tx-camBefore.tx, camArrow.ty-camBefore.ty) > 2,
    `goal (${camBefore.tx},${camBefore.ty})->(${camArrow.tx},${camArrow.ty})`);
  check("arrows do not walk the Tender", dist(preArrow, postArrow) < 3, `moved=${dist(preArrow, postArrow).toFixed(1)}px`);

  // 3. Plain tap on ground: struck road (Nigel 2026-11-03) — must NOT move
  const tp = await tilePoint(2, 0);
  const preTap = await tenderState();
  if (tp) await page.mouse.click(tp.x, tp.y);
  await sleep(2500);
  const postTap = await tenderState();
  check("plain tap does not move Tender (struck 2026-11-03)", dist(preTap, postTap) < 3,
    `moved=${dist(preTap, postTap).toFixed(1)}px tap=${JSON.stringify(tp)}`);

  // 4. Terraform lasso mode armed: WASD still walks
  const tfBtn = await page.evaluate(() => {
    const el = [...document.querySelectorAll("button")].find(b => /terraform/i.test(b.textContent ?? "") || /terraform/i.test(b.getAttribute("aria-label") ?? ""));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width/2, y: r.top + r.height/2, label: (el.textContent ?? "").trim().slice(0,40) };
  });
  console.log("  terraform panel button", JSON.stringify(tfBtn));
  if (tfBtn) {
    await page.mouse.click(tfBtn.x, tfBtn.y);
    await sleep(800);
    const preTf = await tenderState();
    await holdKey("s", 2500);
    const postTf = await tenderState();
    check("WASD walks with Terraform lasso mode open", dist(preTf, postTf) > 8,
      `moved=${dist(preTf, postTf).toFixed(1)}px active=${postTf.active}`);
    await page.mouse.click(tfBtn.x, tfBtn.y); // close mode
    await sleep(600);
  } else check("Terraform lasso button found", false, "no button matched /terraform/");

  // 5. Band-select Awokin (orders wheel opens): WASD still walks
  const band = await bandAllThree(null).catch(e => ({ err: String(e).slice(0,120) }));
  console.log("  band", JSON.stringify(band).slice(0, 200));
  await sleep(600);
  const wheel = await wheelState();
  console.log("  wheel after band", JSON.stringify(wheel));
  const preBand = await tenderState();
  await holdKey("a", 2500);
  const postBand = await tenderState();
  check("WASD walks with selection/orders wheel open", dist(preBand, postBand) > 8,
    `moved=${dist(preBand, postBand).toFixed(1)}px wheel=${wheel.wheel}`);
  await page.keyboard.press("Escape");
  await sleep(500);

  // 6. Terraform ability armed on zodiac wheel: WASD still walks
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  const skyPt = await tilePoint(0, 0);
  const rc = skyPt ?? { x: 512, y: 300 };
  // clear selection so right-click opens the wheel, not a march
  const emptyPt = await safeSkyPoint((await figurePoints()).flatMap(f => [f.feet, f.mid].filter(Boolean)));
  if (emptyPt) { await page.mouse.click(emptyPt.x, emptyPt.y); await sleep(700); }
  await page.mouse.click(rc.x, rc.y, { button: "right" });
  await sleep(900);
  const clickDisc = async (label) => page.evaluate((l) => {
    const el = [...document.querySelectorAll(".gw-disc")].find((d) => d.getAttribute("aria-label") === l);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.x + r.width/2, clientY: r.y + r.height/2 }));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: r.x + r.width/2, clientY: r.y + r.height/2 }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    return true;
  }, label);
  const ability = await clickDisc("Ability");
  await sleep(600);
  const armed = await clickDisc("Terraform");
  await sleep(600);
  console.log("  terraform ability armed", ability, armed, JSON.stringify(await wheelState()));
  const preArm = await tenderState();
  await holdKey("d", 2500);
  const postArm = await tenderState();
  check("Terraform ability armed on wheel", armed === true, `ability=${ability} armed=${armed}`);
  check("WASD walks with Terraform ability armed", dist(preArm, postArm) > 8,
    `moved=${dist(preArm, postArm).toFixed(1)}px armed=${armed}`);
  await page.keyboard.press("Escape");
  await sleep(500);

  // 7. Cursed crossing: walk outward into the cursed rim.
  // Server road rule refuses unwarded cursed entry; the body
  // must stop at the border with a spoken reason, never
  // rubber-band. Hold each direction and watch pos over time.
  const preCurse = await tenderState();
  await page.keyboard.down("w");
  const samples = []; const noticesSeen = [];
  for (let i = 0; i < 10; i++) { await sleep(1000); samples.push(await tenderState());
    const n = (await wheelState()).notice; if (n) noticesSeen.push(n); }
  await page.keyboard.up("w");
  await sleep(4000);
  const postCurse = await tenderState();
  console.log("  curse walk samples", JSON.stringify(samples.map(s => ({ a: s.anchor, x: Math.round(s.pos?.x ?? -1), y: Math.round(s.pos?.y ?? -1) }))));
  console.log("  curse post", JSON.stringify(postCurse), "notice", JSON.stringify((await wheelState()).notice));
  const maxExcursion = Math.max(...samples.map(s => dist(preCurse, s)));
  check("cursed crossing: stops at border, no rubber-band", dist(preCurse, postCurse) >= maxExcursion - 12,
    `maxExcursion=${maxExcursion.toFixed(1)} final=${dist(preCurse, postCurse).toFixed(1)} anchor=${postCurse.anchor}`);
  check("cursed refusal is spoken", noticesSeen.some((n) => /Cursed ground/.test(n)),
    `notices=${JSON.stringify(noticesSeen.slice(-3))}`);

  // 8. Touch pad: coarse pointer, tap Tender -> controller
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }] });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await sleep(500);
  const anchorTile = db.prepare(`SELECT t.q,t.r FROM tender_progress p JOIN territory_tiles t ON t.id=p.tender_tile_id WHERE p.owner_key=?`).get(ownerKey);
  const tenderPt = anchorTile ? await tilePoint(anchorTile.q, anchorTile.r) : null;
  console.log("  tender point", JSON.stringify(tenderPt), JSON.stringify(anchorTile));
  if (tenderPt) { await page.mouse.click(tenderPt.x, tenderPt.y); await sleep(900); }
  const pad = await page.evaluate(() => {
    const el = document.querySelector(".tender-pad");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width/2, y: r.top + r.height/2 };
  });
  console.log("  pad", JSON.stringify(pad));
  if (pad) {
    const prePad = await tenderState();
    await page.mouse.move(pad.x, pad.y);
    await page.mouse.down();
    await page.mouse.move(pad.x + 40, pad.y, { steps: 5 });
    await sleep(2500);
    await page.mouse.up();
    await sleep(600);
    const postPad = await tenderState();
    check("controller pad drag walks the Tender", dist(prePad, postPad) > 8,
      `moved=${dist(prePad, postPad).toFixed(1)}px`);
  } else check("controller pad opens on Tender tap (touch)", false, "pad element not found");
  await shot("tender-movement-20261215.png");
} catch (e) {
  check("drive completed without exception", false, String(e?.stack ?? e).slice(0, 800));
}
console.log("\n== SUMMARY ==");
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}`);
console.log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close().catch(() => {});
process.exit(results.every(r => r.ok) ? 0 : 1);
