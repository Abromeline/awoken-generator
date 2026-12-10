// drive-voxel-lasso-mine — LASSO + MINE + CENTRE-OUT ORDER,
// driven in the real /3d seat (Nigel, 2026-12-10 14:44/14:45).
// Free-drawn lasso round the hex tops (organic, crossing
// territories), Shift adds a lasso, Ctrl toggles one, Raise /
// Mine marks stored with centre-out work rank (0 = middle),
// Lower renamed Mine everywhere player-facing (old "lower"
// rows read as mine), hand hex move unchanged. Real art.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-voxel-lasso-mine.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-lasso-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "mouse-law-" + randomBytes(12).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/voxel-lasso-proof-2026-12-10");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Lasso Tender" });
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
  blobs.put(`lasso/aw${n}.png`, png, "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `lasso/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'root',?,'image/png',?)")
      .run(`Mouse ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Mouse ${n} ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "root" });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?,?,?, 'tender','Terraform Tender',?,?)")
    .run(c.name, c.name, `lasso/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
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


async function lassoAround(cx, cy, rx, ry, picture = null) {
  const pts = [];
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    // organic wobble, not an ellipse and never a square
    const w = 1 + 0.16 * Math.sin(a * 3 + 1.2);
    pts.push({ x: cx + Math.cos(a) * rx * w, y: cy + Math.sin(a) * ry * w });
  }
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down({ button: "left" });
  for (const p of pts.slice(1, 15)) { await page.mouse.move(p.x, p.y, { steps: 2 }); }
  const mid = await page.evaluate(() => {
    const el = document.querySelector(".voxel-lasso polygon");
    return el ? { points: el.getAttribute("points").split(" ").length } : null;
  });
  if (picture) await shot(picture);
  for (const p of pts.slice(15)) { await page.mouse.move(p.x, p.y, { steps: 2 }); }
  await sleep(300);
  await page.mouse.up({ button: "left" });
  await sleep(900);
  return mid;
}
const selCount = async () => Number(await page.evaluate(() => document.body.textContent.match(/(\d+) columns? chosen/)?.[1] ?? -1));
const btnPoint = (word) => page.evaluate((w) => {
  const el = [...document.querySelectorAll("button")].find(b => b.textContent.includes(w));
  if (!el) return null;
  const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, text: el.textContent.trim() };
}, word);

try {
  restoreLand();
  let refused = "";
  try { await call("terraformMark", { mark: "mine", columns: [{ tileId: T(3,0), i: 51, j: 0 }] }, token); }
  catch (e) { refused = String(e.message); }
  check("cursed ground Mine refused in plain words", /cursed/.test(refused), refused.slice(0,140));
  // legacy name: "lower" is stored and served as mine
  await call("terraformMark", { mark: "lower", columns: [{ tileId: T(0,0), i: 0, j: 0 }] }, token);
  const legacy = db.prepare("SELECT terraform_mark AS m, terraform_order AS o FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=0 AND col_j=0").get(ownerKey, T(0,0));
  check("old Lower name stored as Mine, rank 0", legacy?.m === "mine" && legacy?.o === 0, JSON.stringify(legacy));
  await call("terraformMark", { mark: null, columns: [{ tileId: T(0,0), i: 0, j: 0 }] }, token);

  await openSeat("lasso");
  const t0 = Date.now();
  const btn = await btnPoint("Terraform");
  check("Terraform button stands in 3D seat", !!btn, JSON.stringify(btn));
  await page.mouse.click(btn.x, btn.y); await sleep(600);
  const mineBtn0 = await btnPoint("Mine");
  const lowerBtn = await page.evaluate(() => [...document.querySelectorAll("button")].some(b => /Lower/.test(b.textContent)));
  check("Mine button stands, no Lower button", !!mineBtn0 && !lowerBtn, `mine=${mineBtn0?.text} lower=${lowerBtn}`);

  // organic lasso crossing territories round the centre
  const c = await tilePoint(0,0);
  const mid = await lassoAround(c.x, c.y, 64, 40, "lasso-01-mid-draw-20261210.png");
  check("lasso polygon drawn mid-drag (free path, no square)", mid && mid.points > 8, JSON.stringify(mid));
  const lasso = await page.evaluate(() => window.__v08LastTerraformLasso ?? null);
  const territories = new Set((lasso?.cols ?? []).map(x => x.tileId));
  check("lasso chooses columns across territories", lasso && lasso.cols.length > 20 && territories.size >= 2,
    `cols=${lasso?.cols.length} territories=${territories.size}`);
  check("selection count readable", (await selCount()) === lasso.cols.length, `panel=${await selCount()}`);

  // mark Raise: centre-out order stored
  const raiseBtn = await btnPoint("Raise");
  await page.mouse.click(raiseBtn.x, raiseBtn.y); await sleep(1500); await stepRaf(3,"after raise mark");
  const raiseRows = db.prepare("SELECT tile_id AS tileId, col_i AS i, col_j AS j, terraform_order AS o FROM territory_column_state WHERE owner_key=? AND terraform_mark='raise' ORDER BY terraform_order").all(ownerKey);
  const ranks = raiseRows.map(r => r.o);
  const wx = (x) => x.i + x.j/2, wy = (x) => Math.sqrt(3)/2 * x.j;
  const cxm = lasso.cols.reduce((a,x)=>a+wx(x),0)/lasso.cols.length;
  const cym = lasso.cols.reduce((a,x)=>a+wy(x),0)/lasso.cols.length;
  const centreDist = raiseRows.length ? Math.hypot(wx(raiseRows[0])-cxm, wy(raiseRows[0])-cym) : 99;
  const edgeDist = raiseRows.length ? Math.hypot(wx(raiseRows[raiseRows.length-1])-cxm, wy(raiseRows[raiseRows.length-1])-cym) : 0;
  check("Raise stored with centre-out rank 0..n-1, middle first",
    raiseRows.length === lasso.cols.length && ranks[0] === 0 && ranks[ranks.length-1] === ranks.length-1
      && new Set(ranks).size === ranks.length && centreDist < edgeDist,
    `n=${raiseRows.length} centre=${JSON.stringify(raiseRows[0])} dCentre=${centreDist.toFixed(2)} dEdge=${edgeDist.toFixed(2)}`);
  let notice1 = "";
  for (let k = 0; k < 20 && !/middle out/.test(notice1); k++) { await sleep(1000); notice1 = await page.evaluate(() => document.querySelector(".hex-notice")?.textContent ?? ""); }
  check("Raise notice speaks centre-out peak", /middle out/.test(notice1), notice1);
  await shot("lasso-02-raise-marks-20261210.png");

  // Shift-lasso adds, Ctrl-lasso toggles the same ground back out
  const before = await selCount();
  const e = await tilePoint(2,0);
  await page.keyboard.down("Shift");
  await lassoAround(e.x, e.y, 27, 18);
  await page.keyboard.up("Shift");
  const afterShift = await selCount();
  check("Shift-lasso adds without clearing", afterShift > before, `before=${before} after=${afterShift}`);
  await page.keyboard.down("Control");
  await lassoAround(e.x, e.y, 27, 18);
  await page.keyboard.up("Control");
  const afterCtrl = await selCount();
  check("Ctrl-lasso toggles that ground back out", afterCtrl < afterShift, `shift=${afterShift} ctrl=${afterCtrl}`);

  // plain lasso west, mark Mine
  const w = await tilePoint(-2,0);
  await lassoAround(w.x, w.y, 42, 27);
  const mineSel = await selCount();
  const mineBtn = await btnPoint("Mine");
  await page.mouse.click(mineBtn.x, mineBtn.y); await sleep(1500); await stepRaf(3,"after mine mark");
  const mineRows = db.prepare("SELECT terraform_order AS o FROM territory_column_state WHERE owner_key=? AND terraform_mark='mine' ORDER BY terraform_order").all(ownerKey);
  let notice2 = "";
  for (let k = 0; k < 20 && !/marked Mine/.test(notice2); k++) { await sleep(1000); notice2 = await page.evaluate(() => document.querySelector(".hex-notice")?.textContent ?? ""); }
  check("Mine marks stored centre-out, notice says Mine",
    mineRows.length === mineSel && mineRows[0]?.o === 0 && /marked Mine/.test(notice2),
    `sel=${mineSel} db=${mineRows.length} notice=${notice2}`);
  await shot("lasso-03-mine-marks-20261210.png");

  // hand move unchanged
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  await page.mouse.click(c.x, c.y); await sleep(600);
  check("plain click fresh single selection", (await selCount()) === 1);
  const liftBtn = await btnPoint("Lift top hex");
  await page.mouse.click(liftBtn.x, liftBtn.y); await sleep(400);
  const p2 = await tilePoint(2,0);
  await page.mouse.click(p2.x, p2.y); await sleep(1800); await stepRaf(3,"after move");
  const offsets = db.prepare("SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key=? AND offset_cubes != 0").all(ownerKey);
  check("hand move conserved, 2 energy", offsets.length===2 && offsets.reduce((a,r)=>a+r.o,0)===0,
    JSON.stringify(offsets));
  lap(`player session lasso acts in ${((Date.now()-t0)/1000).toFixed(1)}s (gated SwiftShader; real hand is seconds)`);

  const served = await call("getTerritory", {}, token).catch(() => null);
  const servedText = JSON.stringify(served ?? {});
  const servedMine = servedText.split('"mark":"mine"').length - 1;
  const servedOrder = servedText.split('"markOrder":0').length - 1;
  check("Mine + centre rank persist in served territory",
    servedMine >= mineRows.length && servedOrder >= 2 && !servedText.includes('"mark":"lower"'),
    `servedMine=${servedMine} rank0=${servedOrder}`);
} catch (e) {
  console.log("DRIVE ERROR", e);
  check("drive completed without error", false, String(e).slice(0,200));
}
const failed = results.filter(r=>!r.ok);
console.log(`\nLASSO-MINE DRIVE: ${results.length-failed.length} ok, ${failed.length} failed`);
await browser.close().catch(()=>{});
process.exit(failed.length ? 1 : 0);
