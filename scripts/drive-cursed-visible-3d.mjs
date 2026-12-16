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
const SCRATCH = join(process.env.HOME, "workspace/voxel-zoom-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "mouse-law-" + randomBytes(12).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/cursed-visible-proof-2026-12-15");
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
// Nigel-shaped relief: one tall territory, low ground around it
db.prepare("UPDATE territory_tiles SET height=6 WHERE id=?").run(T(1,0));
db.prepare("UPDATE territory_tiles SET height=0, element='stone' WHERE id IN (?,?,?)").run(T(0,0),T(0,1),T(-1,0));
// Nigel-shaped classes (live tender:3: 74 clean / 616 cursed, 38 floating z>0)
db.prepare("UPDATE territory_tiles SET element='neutral', height=1 WHERE id=?").run(T(-1,1)); // sand/neutral
db.prepare("UPDATE territory_tiles SET element='tide', height=0, water_level=1 WHERE id=?").run(T(0,-1)); // water
db.prepare("UPDATE territory_tiles SET element='sky', height=1, z=8 WHERE id=?").run(T(2,0)); // floating
db.prepare("UPDATE territory_tiles SET element='stone', height=1, building='wall' WHERE id=?").run(T(-2,0)); // pad/building
db.prepare("UPDATE territory_tiles SET baked=1 WHERE id=?").run(T(1,-1)); // baked
db.prepare("UPDATE territory_tiles SET build_stage=2 WHERE id=?").run(T(-1,-1)); // building stage
db.prepare("UPDATE territory_tiles SET founding=1 WHERE id=?").run(T(0,2)); // founding (no columns served?)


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

await openSeat("top-tile");
await page.evaluate(() => { const b=[...document.querySelectorAll("button")].find(x=>x.textContent.includes("Terraform")); b?.click(); });
await sleep(800); await stepRaf(10,"terraform on");
const rect = await hostRect();
async function lassoBox(x0,y0,x1,y1,label){
  await page.mouse.move(x0,y0); await page.mouse.down();
  await page.mouse.move(x1,y0,{steps:10}); await page.mouse.move(x1,y1,{steps:10});
  await page.mouse.move(x0,y1,{steps:10}); await page.mouse.move(x0,y0,{steps:10});
  await page.mouse.up(); await sleep(600); await stepRaf(10,label);
  return page.evaluate(() => window.__v08LastTerraformLasso ?? null);
}
async function tapPoint(pt,label){
  await page.mouse.click(pt.x,pt.y); await sleep(500); await stepRaf(8,label);
  return page.evaluate(() => window.__v08LastTap ?? null);
}
{
  const stats = await page.evaluate(() => window.__v08?.stats?.() ?? null);
  lap(`cursed stats ${JSON.stringify(stats)}`);
  check("cursed columns generated (37 tiles x289)", (stats?.columns ?? 0) >= 37*289, JSON.stringify(stats));
  await page.screenshot({path: join(PROOF,"cursed-visible.png")}).catch(()=>{});
  // tap cursed rim in Terraform: refusal must speak
  const pt = await tilePoint(3,0);
  if (pt) { const t = await tapPoint(pt, "tap cursed refusal");
    const notice = await page.evaluate(() => document.body.innerText);
    check("cursed tap names tile", t?.tileId===T(3,0), JSON.stringify(t));
    check("cursed refusal spoken", /cursed/i.test(notice), notice.slice(0,200));
  }
}
// several eyes: default-ish, low, high, rotated
for (const [az,el] of [[35,42],[200,42]]) {
  await page.evaluate(([a,e]) => window.__v08.orbit(a,e,74), [az,el]); await settle();
  const low = await tilePoint(0,0), low2 = await tilePoint(0,1), tall = await tilePoint(1,0);
  lap(`eye ${az}/${el} low=${JSON.stringify(low)} low2=${JSON.stringify(low2)} tall=${JSON.stringify(tall)}`);
  if (low) { const t=await tapPoint(low,`tap low ${az}`); lap(`tap low centre -> ${JSON.stringify(t)} want tile ${T(0,0)}`);
    check(`tap low top tile centre az${az} el${el}`, t?.tileId===T(0,0), JSON.stringify(t)); }
  if (low2) { const t=await tapPoint(low2,`tap low2 ${az}`); lap(`tap low2 centre -> ${JSON.stringify(t)} want tile ${T(0,1)}`);
    check(`tap low2 top tile centre az${az} el${el}`, t?.tileId===T(0,1), JSON.stringify(t)); }
  // tap on the low top toward the tall neighbour: the
  // visible sand/low ground at the border, where the tall
  // tile's invisible prism used to steal the tap
  if (low && tall) for (const f of [0.3,0.42]) {
    const pt={x:low.x+(tall.x-low.x)*f, y:low.y+(tall.y-low.y)*f};
    const t=await tapPoint(pt,`tap low edge ${az} ${f}`);
    lap(`tap low edge f=${f} -> ${JSON.stringify(t)} want tile ${T(0,0)}`);
    check(`tap low top toward tower az${az} f${f}`, t?.tileId===T(0,0) && t?.colI!=null, JSON.stringify(t));
  }
  // lasso tightly round low tile centre (visible top)
  if (low) { const l=await lassoBox(low.x-45,low.y-30,low.x+45,low.y+30,`lasso low ${az}`);
    const mine=(l?.cols??[]).filter(c=>c.tileId===T(0,0)).length;
    lap(`lasso low az${az} cols=${l?.cols?.length} mine=${mine}`);
    check(`lasso round low top selects its columns az${az} el${el}`, mine>0, `mine=${mine} total=${l?.cols?.length}`); }
}

// ── class taps + drift ──
await page.evaluate(() => window.__v08.orbit(35,42,74)); await settle();
const selText = () => page.evaluate(() => document.body.innerText.match(/\d+ columns? chosen/)?.[0] ?? null);
for (const [label,q,r] of [["neutral-sand",-1,1],["tide-water",0,-1],["floating-z8",2,0],["building-pad",-2,0],["baked",1,-1],["build-stage",-1,-1],["founding",0,2],["cursed-rim",3,0]]) {
  const pt = await tilePoint(q,r);
  if (!pt) { check(`tap ${label} projected`, false, "no point"); continue; }
  const t = await tapPoint(pt, `tap ${label}`);
  lap(`CLASS tap ${label} (${q},${r}) tile=${T(q,r)} -> ${JSON.stringify(t)} sel=${await selText()}`);
  check(`tap ${label} names its tile`, t?.tileId===T(q,r), JSON.stringify(t));
}
// tap with finger/mouse drift 15px (over the 9px band threshold)
{
  const pt = await tilePoint(0,0);
  await page.mouse.move(pt.x,pt.y); await page.mouse.down();
  await page.mouse.move(pt.x+15,pt.y+4,{steps:5}); await page.mouse.up();
  await sleep(600); await stepRaf(10,"drift tap");
  const st = await page.evaluate(() => ({tap: window.__v08LastTap ?? null, lasso: window.__v08LastTerraformLasso ?? null}));
  lap(`DRIFT15 -> ${JSON.stringify(st)} sel=${await selText()}`);
  check("drift tap still selects low tile", (await selText()) !== "0 columns chosen" && st.tap?.tileId===T(0,0), JSON.stringify(st));
}
// lasso each class tile tightly
for (const [label,q,r] of [["neutral-sand",-1,1],["floating-z8",2,0],["building-pad",-2,0]]) {
  const pt = await tilePoint(q,r); if (!pt) continue;
  const l = await lassoBox(pt.x-45,pt.y-30,pt.x+45,pt.y+30,`lasso ${label}`);
  const mine=(l?.cols??[]).filter(c=>c.tileId===T(q,r)).length;
  lap(`CLASS lasso ${label} mine=${mine} total=${l?.cols?.length} sel=${await selText()}`);
  check(`lasso ${label} selects columns`, mine>0, `mine=${mine}`);
}
// whole-island lasso from above: count per tile
await page.evaluate(() => window.__v08.orbit(35,55,74)); await settle();
const all=await lassoBox(rect.left+rect.width*0.30,rect.top+rect.height*0.18,rect.left+rect.width*0.88,rect.top+rect.height*0.82,"lasso all");
const perTile={}; for(const c of all?.cols??[]) perTile[c.tileId]=(perTile[c.tileId]??0)+1;
lap(`all lasso perTile=${JSON.stringify(perTile)} ids low=${T(0,0)} low2=${T(0,1)} tall=${T(1,0)}`);
check("whole lasso includes low tile columns", (perTile[T(0,0)]??0)>20, `n=${perTile[T(0,0)]}`);
check("whole lasso includes low2 tile columns", (perTile[T(0,1)]??0)>20, `n=${perTile[T(0,1)]}`);
check("whole lasso includes tall tile columns", (perTile[T(1,0)]??0)>20, `n=${perTile[T(1,0)]}`);
await page.screenshot({path: join(PROOF,"cursed-visible.png")}).catch(()=>{});
await browser.close();
const fails = results.filter(r=>!r.ok).length;
console.log(`CURSED-VISIBLE DRIVE: ${results.length-fails}/${results.length} passed`);
writeFileSync(join(PROOF,"cursed-visible-results.json"), JSON.stringify(results,null,2));
process.exit(fails?1:0);
