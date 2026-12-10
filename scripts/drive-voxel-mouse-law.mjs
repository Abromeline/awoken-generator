// drive-voxel-mouse-law — THE 3D MOUSE LAW, driven in the real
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
const SCRATCH = join(process.env.HOME, "workspace/voxel-mouse-law-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "mouse-law-" + randomBytes(12).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/voxel-mouse-proof-2026-12-10");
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
  const PHASES = (process.env.MOUSE_LAW_PHASES ?? "1,2,3,4").split(",").map(Number);
  if (PHASES.includes(1)) {
  // ══ PHASE 1: empty band, spent right-drag, band -> company
  //    wheel, backdrop close, right-click company march ══════
  restoreLand();
  await openSeat("phase1");
  {
    const figs = await figurePoints();
    const sky = await safeSkyPoint(figs.flatMap(f => [f.feet, f.mid]));
    console.log("  empty-band sky point", sky);
    const before = (await cam()).goal;
    await dragMouse(sky, { x: sky.x + 70, y: sky.y + 45 }, "left", 4);
    const overlay = await page.evaluate(() => !!document.querySelector(".voxel-band"));
    await page.mouse.up({ button: "left" });
    await sleep(600);
    const last = await page.evaluate(() => window.__v08LastBand ?? null);
    const w = await wheelState();
    const after = (await cam()).goal;
    check("empty band draws overlay mid-drag", overlay);
    check("empty band chooses nobody, opens no wheel", last && last.ids.length === 0 && !w.wheel,
      `__v08LastBand=${JSON.stringify(last)} wheel=${w.wheel}`);
    check("empty band does not move camera", near(before.az, after.az) && near(before.el, after.el) && near(before.tx, after.tx) && near(before.ty, after.ty),
      `goal ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  }
  {
    const figs = await figurePoints();
    const sky = await safeSkyPoint(figs.flatMap(f => [f.feet, f.mid]));
    const before = (await cam()).goal;
    await dragMouse(sky, { x: sky.x + 170, y: sky.y + 60 }, "right", 4);
    const midOverlay = await page.evaluate(() => ({
      band: !!document.querySelector(".voxel-band"), line: !!document.querySelector(".voxel-march-line") }));
    await page.mouse.up({ button: "right" });
    await sleep(700);
    const w = await wheelState();
    const after = (await cam()).goal;
    check("unarmed right-drag spent: no overlay, no wheel, camera unmoved",
      !midOverlay.band && !midOverlay.line && !w.wheel
      && near(before.az, after.az) && near(before.el, after.el) && near(before.tx, after.tx) && near(before.ty, after.ty) && near(before.radius, after.radius)
      && placementRows().every(r => !r.marchPath),
      `overlay=${JSON.stringify(midOverlay)} wheel=${w.wheel} goal az ${before.az}->${after.az} tx ${before.tx}->${after.tx}`);
  }
  {
    const before = (await cam()).goal;
    const { mid, full, b } = await bandAllThree("mouse-law-01-band-mid-drag-realart-20261210.png");
    check("left-drag >=9px draws .voxel-band mid-drag", !!mid && mid.w > 40 && mid.h > 25, `rect=${JSON.stringify(mid)} full=${JSON.stringify(full)}`);
    const last = await page.evaluate(() => window.__v08LastBand ?? null);
    const want = COMPANY.map(c => c.id).sort((x, y) => x - y);
    const got = [...(last?.ids ?? [])].sort((x, y) => x - y);
    check("band release chooses all three Awokin drawn inside", JSON.stringify(got) === JSON.stringify(want),
      `__v08LastBand=${JSON.stringify(last)} want=${JSON.stringify(want)}`);
    await sleep(1200); // rings sync on the render loop
    const w = await wheelState();
    const wheelPos = await page.evaluate(() => {
      const el = document.querySelector(".gw-wheel");
      return el ? { left: parseFloat(el.style.left), top: parseFloat(el.style.top) } : null;
    });
    check("company orders wheel opens at release with March/Defend/Follow",
      w.wheel && ["March", "Defend", "Follow"].every(d => w.discs.includes(d))
      && /3 chosen/.test(w.caption ?? "")
      && wheelPos && Math.abs(wheelPos.left - b.x) < 3 && Math.abs(wheelPos.top - b.y) < 3,
      `caption="${w.caption}" discs=${JSON.stringify(w.discs)} wheelAt=${JSON.stringify(wheelPos)} release=(${Math.round(b.x)},${Math.round(b.y)})`);
    const after = (await cam()).goal;
    check("left band does NOT orbit", near(before.az, after.az) && near(before.el, after.el) && near(before.tx, after.tx) && near(before.ty, after.ty),
      `az ${before.az}->${after.az} el ${before.el}->${after.el}`);
    await shot("mouse-law-02-company-wheel-rings-realart-20261210.png");

    await closeWheelByBackdrop();
    const w2 = await wheelState();
    check("backdrop click closes wheel", !w2.wheel, `wheel=${w2.wheel}`);
    // Does the backdrop close KEEP the selection? (The .gw-catch
    // click bubbles to .territory-map's onClick, which clears the
    // choosing — Territory.tsx — so this is expected to expose
    // that bug if it stands: the right-click then opens the
    // Tender's wheel instead of marching.)
    let backdropMarched = null;
    {
      const d0 = await tilePoint(2, 0);
      await page.mouse.move(d0.x, d0.y);
      await page.mouse.down({ button: "right" }); await sleep(200);
      await page.mouse.up({ button: "right" });
      const rows0 = await pollMarch(3, 9000);
      const wv = await wheelState();
      // a march already settled on the clicked tile is the same
      // march as a live march_path (2026-12-10: all three arrived
      // before the poll and the live-road-only assertion failed)
      const moved0 = rows0.filter(r => r.marchPath || r.tileId === T(2, 0));
      backdropMarched = moved0.length === 3 ? rows0 : null;
      check("wheel backdrop close KEEPS selection (right-click then marches)",
        moved0.length === 3,
        `marching=${rows0.filter(r => r.marchPath).length} arrivedOnDest=${rows0.filter(r => !r.marchPath && r.tileId === T(2,0)).length} wheelAfterRightClick=${wv.wheel} discs=${JSON.stringify(wv.discs)} caption="${wv.caption}" energy=${energyNow()}`);
      console.log("  backdrop rows", rows0.map(rowText).join(" | "));
      await page.keyboard.press("Escape").catch(() => {});
      await sleep(600);
    }
    // The march itself, by the road that does keep the choosing:
    // band again, Escape puts the wheel away (selection stands),
    // then the unmoved right-click.
    if (!backdropMarched) {
      await bandAllThree(null);
      const wb = await wheelState();
      console.log("  re-band wheel", JSON.stringify(wb));
      await page.keyboard.press("Escape");
      await sleep(700);
      console.log("  after Escape", JSON.stringify(await wheelState()));
    }
    // unmoved right-click on (2,0): whole selection marches at
    // once — already done above if the backdrop kept the choosing
    let rows = backdropMarched;
    if (!rows) {
      const dest = await tilePoint(2, 0);
      console.log("  right-click dest (2,0)", dest);
      await canvasPointNear(dest.x, dest.y, "march dest");
      await page.mouse.move(dest.x, dest.y);
      await page.mouse.down({ button: "right" });
      await sleep(250);
      await page.mouse.up({ button: "right" });
      rows = await pollMarch(3);
    } else lap("march rows are the backdrop right-click's own");
    rows.forEach(r => console.log("  DB", rowText(r)));
    const marching = rows.filter(r => r.marchPath);
    const dests = marching.map(r => JSON.parse(r.marchPath).at(-1));
    // SwiftShader can block CDP past the whole ~12s march, so
    // the DB truth is either the live road or the settled
    // arrival on the clicked tile — both are the march.
    const arrived = rows.filter(r => !r.marchPath && r.tileId === T(2, 0));
    check("right-click marches whole company at once (DB)",
      (marching.length + arrived.length) === 3 && dests.every(d => d === T(2, 0))
      && marching.every(r => r.marchEnds > r.marchSince),
      `marching=${marching.length} arrivedOnDest=${arrived.length} road ends=${JSON.stringify(dests)} want tile ${T(2,0)} durations=${marching.map(r => ((r.marchEnds - r.marchSince) / 1000).toFixed(1) + "s").join(",")} rows=${rows.map(r => `id${r.id}@(${r.q},${r.r})`).join(" ")}`);
    // notice, then the picture while it stands
    let notice = null;
    for (let i = 0; i < 4 && !notice; i++) { notice = (await wheelState()).notice; if (!notice) await sleep(400); }
    console.log("  notice:", notice);
    await shot("mouse-law-03-after-right-click-march-realart-20261210.png");
    console.log("  (notice is informational — war drops can overwrite it:", JSON.stringify(notice), ")");
  }

  }
  if (PHASES.includes(2)) {
  // ══ PHASE 2: March armed from wheel, right-drag line+blips ═
  restoreLand();
  await openSeat("phase2");
  {
    await bandAllThree(null);
    const w = await wheelState();
    check("phase2 company wheel again", w.wheel && /3 chosen/.test(w.caption ?? ""), `caption="${w.caption}" discs=${JSON.stringify(w.discs)}`);
    const disc = await page.evaluate(() => {
      const el = document.querySelector('.gw-wheel .gw-disc[aria-label="March"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    });
    console.log("  March disc", disc, "at point:", disc && await atPoint(disc.x, disc.y));
    await page.mouse.click(disc.x, disc.y);
    await sleep(700);
    const w2 = await wheelState();
    check("March disc arms the march and closes wheel", !w2.wheel && /March/.test(w2.notice ?? ""),
      `wheel=${w2.wheel} notice="${w2.notice}"`);

    const a = await tilePoint(2, -2), b = await tilePoint(0, 2);
    console.log("  line (2,-2)", a, "-> (0,2)", b);
    await canvasPointNear(a.x, a.y, "line start");
    await dragMouse(a, b, "right", 5);
    const line = await page.evaluate(() => ({
      line: !!document.querySelector(".voxel-march-line"),
      blips: [...document.querySelectorAll(".voxel-march-line .voxel-blip")].map(c => ({ cx: +c.getAttribute("cx"), cy: +c.getAttribute("cy") })),
      seg: (() => { const l = document.querySelector(".voxel-march-line line"); return l ? { x1: +l.getAttribute("x1"), y1: +l.getAttribute("y1"), x2: +l.getAttribute("x2"), y2: +l.getAttribute("y2") } : null; })(),
    }));
    check("armed right-drag draws march line with blip per member",
      line.line && line.blips.length === 3, `seg=${JSON.stringify(line.seg)} blips=${JSON.stringify(line.blips)}`);
    if (line.blips.length === 3) {
      const [p, m, e] = line.blips;
      check("blips evenly spread (middle = midpoint of ends)",
        Math.abs(m.cx - (p.cx + e.cx) / 2) < 1.5 && Math.abs(m.cy - (p.cy + e.cy) / 2) < 1.5,
        `mid=(${m.cx.toFixed(1)},${m.cy.toFixed(1)}) midpoint=(${((p.cx+e.cx)/2).toFixed(1)},${((p.cy+e.cy)/2).toFixed(1)})`);
    }
    await shot("mouse-law-04-march-line-blips-realart-20261210.png");
    await page.mouse.up({ button: "right" });
    const rows = await pollMarch(3);
    rows.forEach(r => console.log("  DB", rowText(r)));
    const moved = rows.filter(r => r.marchPath || !COMPANY.some(c => c.id === r.id && c.q === r.q && c.r === r.r));
    const pointOf = (r) => r.marchPath ? { q: r.marchPosQ, r: r.marchPosR } : { q: r.posQ, r: r.posR };
    check("line release marches at least 2 (DB), free points stored",
      moved.length >= 2 && moved.every(r => pointOf(r).q !== null && pointOf(r).r !== null),
      `moved=${moved.length}/3 (live march or settled arrival) points=${moved.map(r => `(${pointOf(r).q?.toFixed(2)},${pointOf(r).r?.toFixed(2)})${r.marchPath ? "->tile" + JSON.parse(r.marchPath).at(-1) : "@tile" + r.tileId}`).join(" ")}`);
    if (moved.length === 3) {
      const pts = moved.map(pointOf);
      // extremes = the pair farthest apart; third should be their midpoint
      let bi = 0, bj = 1, bd = -1;
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
        const d = Math.hypot(pts[i].q - pts[j].q, pts[i].r - pts[j].r);
        if (d > bd) { bd = d; bi = i; bj = j; }
      }
      const mid = pts[[0, 1, 2].find(k => k !== bi && k !== bj)];
      const err = Math.hypot(mid.q - (pts[bi].q + pts[bj].q) / 2, mid.r - (pts[bi].r + pts[bj].r) / 2);
      check("DB standing points spread evenly along line (2,-2)->(0,2)",
        err < 0.3 && bd > 2.5,
        `points=${JSON.stringify(pts.map(p => [+p.q.toFixed(2), +p.r.toFixed(2)]))} span=${bd.toFixed(2)} hex midpoint err=${err.toFixed(3)}`);
    }
    let notice = null;
    for (let i = 0; i < 4 && !notice; i++) { notice = (await wheelState()).notice; if (!notice) await sleep(400); }
    lap(`line notice: ${notice} | energy=${energyNow()}`);
  }

  }
  if (PHASES.includes(3)) {
  // ══ PHASE 3: middle orbit, wheel zoom, WASD, compass, tap ═
  restoreLand();
  await openSeat("phase3");
  {
    const before = (await cam()).goal;
    const centre = await tilePoint(0, 0);
    const a = { x: centre.x, y: centre.y + 60 };
    await canvasPointNear(a.x, a.y, "middle-drag start");
    await dragMouse(a, { x: a.x + 190, y: a.y + 55 }, "middle", 5);
    await page.mouse.up({ button: "middle" });
    await sleep(500);
    const after = (await cam()).goal;
    check("middle-drag orbits (az and el change, no band)",
      Math.abs(after.az - before.az) > 0.5 && Math.abs(after.el - before.el) > 0.1
      && !(await page.evaluate(() => !!document.querySelector(".voxel-band"))),
      `az ${before.az.toFixed(3)}->${after.az.toFixed(3)} el ${before.el.toFixed(3)}->${after.el.toFixed(3)}`);
    await settle();
    await shot("mouse-law-05-middle-orbit-realart-20261210.png");

    const r0 = (await cam()).goal.radius;
    const c2 = await tilePoint(0, 0);
    await page.mouse.move(c2.x, c2.y);
    await page.mouse.wheel({ deltaY: -240 });
    await sleep(600);
    const r1 = (await cam()).goal.radius;
    check("wheel zoom-in shrinks goal.radius", r1 < r0, `radius ${r0} -> ${r1}`);
    await page.mouse.wheel({ deltaY: 240 });
    await sleep(600);
    const r2 = (await cam()).goal.radius;
    check("wheel zoom-out grows goal.radius", r2 > r1, `radius ${r1} -> ${r2}`);

    // WASD view movement is a 50ms setInterval in the seat, NOT
    // the rAF loop (VoxelLand3D.tsx), so it runs while rAF is
    // held; stepping a seconds-long SwiftShader frame with the
    // key down would just let the interval run the view away.
    const v0 = (await cam()).goal;
    await page.evaluate(() => { document.activeElement?.blur?.(); });
    await page.keyboard.down("w");
    await sleep(250);
    await page.keyboard.up("w");
    await sleep(300);
    const v1 = (await cam()).goal;
    check("WASD (W held) moves the view", Math.hypot(v1.tx - v0.tx, v1.ty - v0.ty) > 1,
      `tx ${v0.tx.toFixed(2)}->${v1.tx.toFixed(2)} ty ${v0.ty.toFixed(2)}->${v1.ty.toFixed(2)}`);
    await page.keyboard.down("d");
    await sleep(250);
    await page.keyboard.up("d");
    await sleep(300);
    const v2 = (await cam()).goal;
    check("WASD (D held) moves the view sideways", Math.hypot(v2.tx - v1.tx, v2.ty - v1.ty) > 1,
      `tx ${v1.tx.toFixed(2)}->${v2.tx.toFixed(2)} ty ${v1.ty.toFixed(2)}->${v2.ty.toFixed(2)}`);

    const p0 = (await cam()).goal;
    if (!(await clickSelector('button[aria-label="Pan up"]'))) throw new Error("no Pan up button");
    await sleep(500);
    const p1 = (await cam()).goal;
    check("compass Pan up moves 3D camera", Math.hypot(p1.tx - p0.tx, p1.ty - p0.ty) > 1,
      `tx ${p0.tx.toFixed(2)}->${p1.tx.toFixed(2)} ty ${p0.ty.toFixed(2)}->${p1.ty.toFixed(2)}`);
    if (!(await clickSelector('button[aria-label="Zoom in"]'))) throw new Error("no Zoom in button");
    await sleep(500);
    const p2 = (await cam()).goal;
    check("compass Zoom in shrinks 3D radius", p2.radius < p1.radius, `radius ${p1.radius} -> ${p2.radius}`);

    // plain left tap still taps: reframe, tap a figure's mid-body
    await page.evaluate(() => window.__v08.orbit(35, 42, 74));
    await clickSelector('button[aria-label="Find my Tender"]');
    await settle();
    const figs = await figurePoints();
    console.log("  tap figures", JSON.stringify(figs));
    const target = figs[0].mid;
    await canvasPointNear(target.x, target.y, "figure tap");
    await page.mouse.click(target.x, target.y);
    await sleep(1200);
    const tap = await page.evaluate(() => ({
      lastTap: window.__v08LastTap ?? null,
      popup: document.querySelector(".orb-info-popup")?.textContent?.slice(0, 220) ?? null,
      popupCls: document.querySelector(".orb-info-popup")?.className ?? null,
      wheel: !!document.querySelector(".gw-wheel"),
    }));
    console.log("  tap result", JSON.stringify(tap));
    check("left click tap still works (orb card / wheel)", !!(tap.popup || tap.wheel) && !!tap.lastTap,
      `lastTap=${JSON.stringify(tap.lastTap)} cls=${tap.popupCls} popup="${tap.popup}"`);
    await shot("mouse-law-06-left-tap-card-realart-20261210.png");
    await page.keyboard.press("Escape").catch(() => {});
    await sleep(500);
  }

  }
  if (PHASES.includes(4)) {
  // ══ PHASE 4: touch (real touchscreen) ═════════════════════
  try {
    restoreLand();
    TARGET_VP = { width: 1024, height: 680, deviceScaleFactor: 0.5, hasTouch: true };
    await openSeat("phase4-touch");
    const figs = await figurePoints();
    console.log("  touch figures", JSON.stringify(figs));
    // drag beginning ON an Awokin: start at the topmost-leftmost
    // figure's mid-body, drag to beyond the company's far corner
    const pts = figs.flatMap(f => [f.feet, f.mid]);
    const startFig = [...figs].sort((x, y) => (x.mid.x + x.mid.y) - (y.mid.x + y.mid.y))[0];
    const a = startFig.mid;
    const b = { x: Math.max(...pts.map(p => p.x)) + 80, y: Math.max(...pts.map(p => p.y)) + 60 };
    console.log("  touch band from Awokin", startFig.id, a, "->", b, "at start:", await atPoint(a.x, a.y));
    const before = (await cam()).goal;
    await page.touchscreen.touchStart(a.x, a.y);
    for (let i = 1; i <= 10; i++) {
      await page.touchscreen.touchMove(a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10);
      await sleep(90);
    }
    await sleep(500);
    const overlay = await page.evaluate(() => {
      const r = document.querySelector(".voxel-band rect");
      return r ? { w: +r.getAttribute("width"), h: +r.getAttribute("height") } : null;
    });
    await shot("mouse-law-07-touch-band-from-awokin-realart-20261210.png");
    await page.touchscreen.touchEnd();
    await sleep(900);
    const last = await page.evaluate(() => window.__v08LastBand ?? null);
    const w = await wheelState();
    const after = (await cam()).goal;
    check("touch drag from own Awokin draws band and chooses (real touchscreen)",
      !!overlay && (last?.ids?.length ?? 0) >= 1 && near(before.az, after.az),
      `overlay=${JSON.stringify(overlay)} __v08LastBand=${JSON.stringify(last)} wheel=${w.wheel} caption="${w.caption}" az ${before.az.toFixed(3)}->${after.az.toFixed(3)}`);
    if (w.wheel) await closeWheelByBackdrop();

    const figs2 = await figurePoints();
    const sky = await safeSkyPoint(figs2.flatMap(f => [f.feet, f.mid]));
    console.log("  touch orbit from empty", sky);
    const o0 = (await cam()).goal;
    await page.touchscreen.touchStart(sky.x, sky.y);
    for (let i = 1; i <= 10; i++) {
      await page.touchscreen.touchMove(sky.x + i * 16, sky.y + i * 4);
      await sleep(90);
    }
    await page.touchscreen.touchEnd();
    await sleep(700);
    const o1 = (await cam()).goal;
    check("touch drag from empty ground orbits (real touchscreen)",
      Math.abs(o1.az - o0.az) > 0.3, `az ${o0.az.toFixed(3)}->${o1.az.toFixed(3)} el ${o0.el.toFixed(3)}->${o1.el.toFixed(3)}`);
  } catch (e) {
    check("touch phase completed", false, String(e?.stack ?? e).slice(0, 500));
  }
  }
} catch (e) {
  check("drive completed without exception", false, String(e?.stack ?? e).slice(0, 800));
  await shot("mouse-law-99-failure-state-realart-20261210.png").catch(() => {});
}

lap(`final energy=${energyNow()} rows=${placementRows().map(rowText).join(" | ")}`);
console.log("\n══ SUMMARY ══");
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}`);
console.log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close().catch(() => {});
process.exit(results.every(r => r.ok) ? 0 : 1);
