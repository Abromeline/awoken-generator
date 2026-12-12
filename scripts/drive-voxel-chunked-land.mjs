// drive-voxel-chunked-land — smooth-running Build 1 in the
// real /3d seat (2026-12-11): a real brick dug and placed by
// passive lives (Mine + Raise marks on the centre tile, legs
// clock-forwarded in the DB between the seat's own ticks, as
// drive-voxel-movement-bricks names it) visibly updates the
// land mesh — the Push 142 defect was that it never did —
// and each update rebuilds only the named tiles, never the
// whole land. Real art (Mor-Gul-Dunn, Child of Time).
// Screenshots in ~/workspace/voxel-chunked-land-proof/.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-voxel-chunked-land.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-chunked-land-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "chunked-land-drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/voxel-chunked-land-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok });
  lap(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  return !!ok;
};

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

// ── seed: radius-3 disc, clean to radius 2 (19 drawn tiles),
// cursed rim, lighthouse lit, two Awokin west, Tender east
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Chunked Tender" });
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
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(2, 0), ownerKey);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const COMPANY = [
  { name: "Mor-Gul-Dunn", q: -2, r: 0, host: "host-mor-gul-dunn.png", pre: "mgd", el: "stone", extra: 3 },
  { name: "Child of Time", q: -1, r: 1, host: "host-child-of-time.png", pre: "cot", el: "root", extra: 0 },
];
for (const [n, c] of COMPANY.entries()) {
  blobs.put(`chunked/aw${n}.png`, readFileSync(join(ART, c.host)), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head", ...Array(c.extra).fill("body")]) {
    const key = `chunked/aw${n}-${cat}-${parts.length}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,?,?,'image/png',?)")
      .run(`Chunked ${n} ${cat}`, cat, c.el, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Chunked ${n} ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: c.el });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?,?,?, 'tender','Chunked Tender',?,?)")
    .run(c.name, c.name, `chunked/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
}
lap(`seeded: centre tile=${T(0, 0)}, company ${COMPANY.map((c) => `${c.name}@(${c.q},${c.r})`).join(", ")}`);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }),
});
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;

// ── browser: gated rAF, no resizes (the proven SwiftShader
// technique of drive-voxel-passive-lives; pictures are stills
// at CSS 1024x680 / DPR 0.5, device proof this is not) ──
const browser = await puppeteer.launch({
  headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation",
    "--disable-background-timer-throttling"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => lap(`[pageerror] ${String(e).slice(0, 240)}`));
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
    try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); } catch { /* no canvas yet */ }
    return { ran, queued: window.__rafQueue.length, done: window.__rafDone };
  };
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
    document.head.appendChild(st);
  });
  localStorage.setItem("awoken-tender-token", tok);
  if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);

const stepRaf = (n) => page.evaluate((k) => window.__stepRaf(k), n);
const stats = () => page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
async function shot(name) {
  await stepRaf(1);
  await page.screenshot({ path: join(PROOF, name), timeout: 300000 });
  lap(`wrote ${name}`);
}
async function clickSelector(sel) {
  const pt = await page.evaluate((q) => {
    const el = document.querySelector(q); if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
  }, sel);
  if (!pt?.w) return false;
  await page.mouse.click(pt.x, pt.y);
  return true;
}

lap("goto /3d");
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => lap(`goto slow: ${String(e).slice(0, 90)}`));
let st = null;
for (let i = 0; i < 240; i++) {
  const s = await page.evaluate(() => ({
    v08: !!window.__v08,
    gate: !!document.querySelector(".voxel-seat-gatebox input"),
    stats: window.__v08?.stats?.() ?? window.__v08Stats ?? null,
  })).catch((e) => ({ err: String(e).slice(0, 120) }));
  st = s.stats ?? null;
  if (i % 10 === 0 || st?.tiles) lap(`load poll ${i}: ${JSON.stringify(s)}`);
  if (st?.tiles > 0) break;
  if (i === 8 && s.gate) {
    await page.evaluate(() => document.querySelector(".voxel-seat-gatebox input")?.focus());
    await page.keyboard.type(process.env.WORKSHOP_PASSWORD);
    await clickSelector(".voxel-seat-gatebox button");
  }
  await stepRaf(2);
  await sleep(1000);
}
if (!st?.tiles) throw new Error("seat never stood");
for (let i = 0; i < 60; i++) {
  st = await stats();
  if (st?.columns > 0 && st.queued === 0 && st.figures >= 3) break;
  await stepRaf(10);
  await sleep(700);
}
lap(`standing stats ${JSON.stringify(st)}`);
check("land stands tile by tile (one group per drawn tile)",
  st.chunks === 19 && st.queued === 0, `chunks=${st.chunks} queued=${st.queued} triangles=${st.triangles}`);
for (let i = 0; i < 4; i++) { if (!(await clickSelector(".margin-guide-dismiss"))) break; await sleep(400); }
await page.evaluate(() => window.__v08.orbit(35, 42, 62));
for (let batch = 0; batch < 6; batch++) await stepRaf(15);
await shot("01-before-brick.png");
const trisBefore = (await stats()).triangles;

// ── the brick road: Mine the centre column, Raise a column
// three steps east on the same tile; the seat's own passive
// tick works the legs, clock-forwarded between polls ──
await call("terraformMark", { mark: "mine", columns: [{ tileId: T(0, 0), i: 0, j: 0 }] }, token);
await call("terraformMark", { mark: "raise", columns: [{ tileId: T(0, 0), i: 3, j: 0 }] }, token);
lap("marks laid: mine centre column (0,0), raise (3,0) on the centre tile");

const offsetAt = (i, j) => db.prepare(
  "SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
  .get(ownerKey, T(0, 0), i, j)?.o ?? 0;
const updatesSeen = [];
let carriedId = null, dugAt = null, placedAt = null, shotCarried = false;
for (let k = 0; k < 90; k++) {
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  await sleep(1600); // the seat's passive tick + snapshot land
  await stepRaf(12); // drain the tile build queue
  st = await stats();
  const u = st?.lastLandUpdate;
  const uKey = JSON.stringify(u);
  if (u && updatesSeen[updatesSeen.length - 1] !== uKey) {
    updatesSeen.push(uKey);
    lap(`land update: ${uKey} triangles=${st.triangles} queued=${st.queued} carriedVisible=${st.carriedBricksVisible}`);
  }
  const carrying = db.prepare("SELECT id FROM brick_entities WHERE owner_key=? AND state='carried'").get(ownerKey);
  if (carrying && !carriedId) {
    carriedId = carrying.id;
    dugAt = { offsetCentre: offsetAt(0, 0), triangles: st.triangles, update: u };
    lap(`brick #${carriedId} carried; centre column offset=${dugAt.offsetCentre}`);
    if (!shotCarried) { await shot("02-brick-carried.png"); shotCarried = true; }
  }
  if (carriedId) {
    const row = db.prepare("SELECT * FROM brick_entities WHERE id=?").get(carriedId);
    if (row.state === "placed" || row.state === "founding") {
      placedAt = { row, offsetRaise: offsetAt(3, 0), triangles: st.triangles, update: u };
      lap(`brick #${carriedId} placed tile=${row.tile_id} col=(${row.col_i},${row.col_j}) level=${row.level} side=${row.side}; raise column offset=${placedAt.offsetRaise}`);
      break;
    }
  }
  if (k % 10 === 9) lap(`poll ${k}: centre offset=${offsetAt(0, 0)} raise offset=${offsetAt(3, 0)} carried=${carriedId}`);
}
await stepRaf(15);
await shot("03-after-place.png");
st = await stats();
lap(`final stats ${JSON.stringify(st)}`);
lap(`land updates seen:\n  ${updatesSeen.join("\n  ")}`);

check("a real brick was dug and carried (entity in hand)", !!carriedId, `brick=${carriedId}`);
check("the same brick entity was placed", !!placedAt,
  placedAt ? `brick #${carriedId} col=(${placedAt.row.col_i},${placedAt.row.col_j})` : "never placed");
check("centre column dug down / raise column built up in the served record",
  (dugAt?.offsetCentre ?? 0) < 0 || (placedAt?.offsetRaise ?? 0) > 0,
  `centre=${dugAt?.offsetCentre} raise=${placedAt?.offsetRaise}`);
const smallUpdates = updatesSeen.map((x) => JSON.parse(x))
  .filter((u) => u && !u.wholeMesh && !u.wholeGenerate && u.meshDirty > 0);
check("brick updates rebuilt only the named tiles (never whole land)",
  smallUpdates.length > 0 && smallUpdates.every((u) => u.meshDirty <= 7),
  smallUpdates.map((u) => `dirty=${u.meshDirty}/regen=${u.regenerated}`).join(" "));
check("mesh triangles moved with the brick (the land is not stale)",
  st.triangles !== trisBefore, `triangles ${trisBefore} -> ${st.triangles}`);
const beforePng = readFileSync(join(PROOF, "01-before-brick.png"));
const afterPng = readFileSync(join(PROOF, "03-after-place.png"));
check("pictures differ before/after the brick road", !beforePng.equals(afterPng),
  `${beforePng.length} vs ${afterPng.length} bytes`);
check("build queue drained at the end", st.queued === 0, `queued=${st.queued} chunks=${st.chunks}`);

writeFileSync(join(PROOF, "drive-log.txt"),
  results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join("\n")
  + `\nland updates:\n${updatesSeen.join("\n")}\n`);
lap(`RESULT ${results.filter((r) => r.ok).length}/${results.length}`);
await browser.close().catch(() => {});
process.exit(results.every((r) => r.ok) ? 0 : 1);
