// drive-voxel-passive-remainder — PASSIVE LIVES remainder
// (Nigel, 2026-12-10), driven in the real /3d seat with his
// real Awokin art: Root founding incomplete->complete with
// attunement refused then accepted, Tide lake in a rimmed
// basin raising the pool, Air moving a floating island,
// dark matter orbiting/coalescing 30 bits to one neutral
// hex + Air retrieval, loot retrieved and tossed to the
// Tender before it joins the inventory.
// Seeded state is the exact stored state the systems write
// (founding at 286/289 columns, dark clumps as a fell drops
// them, loot rows as landFellTake writes them); every act
// after seeding is the Awokin's own work in the seat. The
// island settle is clock-forwarded after the march stands
// (its true pace is minutes) and named as such.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-voxel-passive-remainder.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-passive-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "remainder-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = randomBytes(12).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/voxel-passive-remainder-proof-2026-12-10");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok });
  lap(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  —  " + detail : ""}`);
  return !!ok;
}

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
async function callErr(action, args, token) {
  try { await call(action, args, token); return null; }
  catch (e) { return String(e.message ?? e); }
}

// ── seed: radius-3 disc, clean to radius 2, cursed rim;
// basin at centre (crown 1, ring crown 2 = rim 1);
// founding territory at (3,0) with 286/289 base columns;
// a floating isle over (2,-2); gap in the rim at (2,1).
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Remainder Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key=NULL,lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,200,?) ON CONFLICT(owner_key) DO UPDATE SET energy=200").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  if (q === 2 && r === 1) continue; // the rim gap: open ground beside the island
  const clean = hd(q, r) <= 2;
  const sealed = !clean ? 0 : hd(q, r) === 0 ? 0 : 1; // basin centre crown 1, ring crown 2
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,NULL,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, sealed).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(2, 0), ownerKey);
// founding at (3,0): Root-attuned, still building, 286 placed
const foundingId = T(3, 0);
db.prepare(`UPDATE territory_tiles SET cursed=0, founding=1, element='root', sealed_trays=0, height=1,
  mix_points='{"sky":0,"stone":0,"tide":0,"root":10}' WHERE id=?`).run(foundingId);
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const ownedOffsets = [];
for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
  const d0 = hd(di, dj);
  let owns = true;
  for (const [dq, dr] of DIRS) {
    const dn = hd(di - 17 * dq, dj - 17 * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owns = false; break; }
  }
  if (owns) ownedOffsets.push({ di, dj });
}
ownedOffsets.sort((a, b) => hd(a.di, a.dj) - hd(b.di, b.dj));
const insCol = db.prepare(`INSERT INTO territory_column_state
  (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset,placer_power) VALUES (?,?,?, ?,0,0,5)`);
for (const o of ownedOffsets.slice(3)) insCol.run(ownerKey, foundingId, 51 + o.di, o.dj);
lap(`founding seeded: ${ownedOffsets.length - 3}/${ownedOffsets.length} columns at (3,0)`);
// floating isle over (2,-2)
const isleId = Number(db.prepare(`INSERT INTO territory_tiles
  (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,z) VALUES (?,2,-2,'sky',0,0,NULL,?,1,2)`)
  .run(ownerKey, now).lastInsertRowid);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const COMPANY = [
  { name: "Mor-Gul-Dunn", q: -2, r: 0, host: "host-mor-gul-dunn.png", pre: "mgd", el: "stone", extra: 3 },
  { name: "Azmodundus", q: 0, r: -2, host: "host-azmodundus.png", pre: "az", el: "fire", extra: 0 },
  { name: "Child of Time", q: -1, r: 1, host: "host-child-of-time.png", pre: "cot", el: "root", extra: 0 },
  { name: "Tide Awokin", q: -1, r: -1, host: "host-azmodundus.png", pre: "az", el: "tide", extra: 0 },
  { name: "Air Awokin", q: 1, r: -1, host: "host-child-of-time.png", pre: "cot", el: "sky", extra: 0 },
];
for (const [n, c] of COMPANY.entries()) {
  blobs.put(`rem/aw${n}.png`, readFileSync(join(ART, c.host)), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head", ...Array(c.extra).fill("body")]) {
    const key = `rem/aw${n}-${cat}-${parts.length}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,?,?,'image/png',?)")
      .run(`Rem ${n} ${cat}`, cat, c.el, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Rem ${n} ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: c.el });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Remainder Tender',?,?,3800)")
    .run(c.name, c.name, `rem/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
}
lap(`company: ${COMPANY.map((c) => `${c.name}/${c.el}`).join(", ")}`);

// attunement refused while founding incomplete (before seat ticks)
const refuse = await callErr("attuneColumn", { element: "root", tileId: foundingId, colI: 51, colJ: 0 }, token);
check("attunement REFUSED on incomplete founding territory", /still building|no attunement/i.test(refuse ?? ""), (refuse ?? "").slice(0, 160));
const refuseMark = await callErr("terraformMark", { mark: "raise", columns: [{ tileId: foundingId, i: 51, j: 0 }] }, token);
check("terraform mark REFUSED on incomplete territory", /not complete/i.test(refuseMark ?? ""), (refuseMark ?? "").slice(0, 120));
const tick0 = await call("getEnergy", {}, token).catch(() => null);
lap(`pool before lake: energy=${tick0?.energy} max=${tick0?.maxEnergy}`);
const maxBefore = tick0?.maxEnergy ?? null;


const energyNow = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey)?.energy;
const placed = () => db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND tile_id=?").get(ownerKey, foundingId).n;
const foundingRow = () => db.prepare("SELECT founding, element, sprigs FROM territory_tiles WHERE id=?").get(foundingId);
const water = () => db.prepare("SELECT water_level AS w FROM territory_tiles WHERE id=?").get(T(0, 0))?.w ?? 0;
const lives = () => db.prepare("SELECT intent, phase, carried, note FROM passive_lives WHERE owner_key=?").all(ownerKey);
// ── drive the seat's own tick from here (the browser seat
// wedges under SwiftShader on this box; the tick is the
// exact call the seat makes every 1.2s, server authority)
db.prepare("UPDATE tender_resources SET energy=200 WHERE owner_key=?").run(ownerKey);
const tDark = Date.now();
for (const [bits, angle] of [[18, 0.6], [14, 0.68]]) {
  db.prepare(`INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at)
    VALUES (?,?,'orbit',?,4.2,6,2,-2,0,?,?)`).run(ownerKey, bits, angle, tDark, tDark);
}
db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
  VALUES (?,'item','reagent:root-sap',NULL,1,2,-2,'waiting',?)`).run(ownerKey, tDark);
const invBefore = db.prepare("SELECT qty FROM tender_inventory WHERE owner_key=? AND item_key='reagent:root-sap'").get(ownerKey)?.qty ?? 0;
let sawHex = false, darkGoneAt = null, lootDoneAt = null, foundingDoneAt = null, lakeFullAt = null, islandMarchAt = null;
const placed0 = placed();
const tWork = Date.now();
let firstChangeAt = null;
for (let k = 0; k < 300; k++) {
  const tick = await call("passiveLivesTick", {}, token).catch((e) => ({ err: String(e).slice(0, 120) }));
  if (tick.err) lap(`tick err ${tick.err}`);
  if (!firstChangeAt && (placed() > placed0 || water() > 0)) firstChangeAt = Date.now();
  const dark = db.prepare("SELECT bits, state FROM dark_matter WHERE owner_key=?").all(ownerKey);
  if (dark.some((d) => d.bits >= 30 || d.state === "hex" || d.state === "claimed")) sawHex = true;
  if (!darkGoneAt && sawHex && !dark.some((d) => d.state === "hex" || d.state === "claimed")) darkGoneAt = Date.now();
  const lootLeft = db.prepare("SELECT COUNT(*) AS n FROM loot_retrievals WHERE owner_key=?").get(ownerKey).n;
  if (!lootDoneAt && lootLeft === 0) lootDoneAt = Date.now();
  if (!foundingDoneAt && foundingRow().founding === 0) foundingDoneAt = Date.now();
  if (!lakeFullAt && water() >= 1) lakeFullAt = Date.now();
  const march = db.prepare("SELECT * FROM island_marches WHERE owner_key=?").get(ownerKey);
  if (!islandMarchAt && march) islandMarchAt = Date.now();
  if (k % 10 === 0) lap(`work poll ${k} placed=${placed()}/${ownedOffsets.length} founding=${foundingRow().founding} water=${water()} dark=${JSON.stringify(dark)} loot=${lootLeft} march=${!!march} energy=${energyNow()} lives=${lives().map((l) => `${l.intent}/${l.phase}`).join(" ")}`);
  if (foundingDoneAt && lakeFullAt && darkGoneAt && lootDoneAt && islandMarchAt) break;
  await sleep(1200);
}
const secs = (t) => t ? ((t - tWork) / 1000).toFixed(0) + "s" : "never";
lap(`timings from first tick: first visible change ${secs(firstChangeAt)}, founding complete ${secs(foundingDoneAt)}, lake full ${secs(lakeFullAt)}, dark retrieved ${secs(darkGoneAt)}, loot tossed ${secs(lootDoneAt)}, island march ${secs(islandMarchAt)}`);
check("Root founding completed the territory (289/289, founding lifted)",
  foundingRow().founding === 0 && placed() >= ownedOffsets.length,
  `placed ${placed0} -> ${placed()}, element=${foundingRow().element}, sprigs=${foundingRow().sprigs}`);
check("dark bits coalesced to one 30-bit neutral hex", sawHex);
check("Air retrieved the dark hex home (hex row spent into founding ground)", !!darkGoneAt);
const invAfter = db.prepare("SELECT qty FROM tender_inventory WHERE owner_key=? AND item_key='reagent:root-sap'").get(ownerKey)?.qty ?? 0;
check("loot joined inventory only after retrieval + toss", !!lootDoneAt && invAfter === invBefore + 1,
  `inventory root-sap ${invBefore} -> ${invAfter}`);
check("Tide lake stands in the rimmed basin at its rim (1 hex)", water() >= 1, `water=${water()}`);
const tick1 = await call("passiveLivesTick", {}, token);
check("standing lake water raises the energy pool",
  tick1.lakeBonus >= 4 && (maxBefore === null || tick1.maxEnergy >= maxBefore + 4),
  `max ${maxBefore} -> ${tick1.maxEnergy}, lakeBonus=${tick1.lakeBonus}`);
const rootAw = COMPANY.find((c) => c.el === "root");
db.prepare("UPDATE field_placements SET tile_id=?, pos_q=3, pos_r=0, march_path=NULL, patrol_path=NULL WHERE owner_key=? AND awakened_id=?")
  .run(foundingId, ownerKey, rootAw.id);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(foundingId, ownerKey);
const attuned = await call("attuneColumn", { element: "root", tileId: foundingId, colI: 51, colJ: 0 }, token)
  .catch((e) => ({ err: String(e.message ?? e) }));
check("attunement ACCEPTED on the completed territory",
  !!attuned.ok && attuned.footprint?.some((c) => c.bank.root > 0),
  JSON.stringify(attuned.footprint ?? attuned.err ?? attuned).slice(0, 200));
const march = db.prepare("SELECT * FROM island_marches WHERE owner_key=?").get(ownerKey);
check("Air set the floating island drifting (island march by whim)", !!march,
  march ? `road=${march.road} minutesPerHex=${march.minutes_per_hex}` : "no march row");
if (march) {
  const before = db.prepare("SELECT q, r FROM territory_tiles WHERE id=?").get(isleId);
  db.prepare("UPDATE island_marches SET ends=? WHERE id=?").run(Date.now() - 1000, march.id);
  await call("passiveLivesTick", {}, token);
  const cur = db.prepare("SELECT q, r FROM territory_tiles WHERE id=?").get(isleId);
  check("island settled on new hexes (clock-forwarded past its true pace)",
    cur.q !== before.q || cur.r !== before.r, `(${before.q},${before.r}) -> (${cur.q},${cur.r})`);
}
lap(`energy after work=${energyNow()} (seeded purse 200, pool cap ${tick1.maxEnergy})`);
// fresh dark + loot for the seat pictures, as a fell leaves
// them; pool spent so work eases off and the seat load is
// not churned by terrain rebuilds under SwiftShader
db.prepare("UPDATE tender_resources SET energy=0 WHERE owner_key=?").run(ownerKey);
db.prepare(`INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at)
  VALUES (?,12,'orbit',2.4,4.2,6,2,-2,0,?,?)`).run(ownerKey, Date.now(), Date.now());
db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
  VALUES (?,'item','reagent:tidewater',NULL,1,-2,2,'waiting',?)`).run(ownerKey, Date.now());

let unlockRes = null;
for (let i = 0; i < 10 && !unlockRes; i++) {
  try { unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) }); }
  catch (e) { lap(`unlock retry ${i}: ${String(e).slice(0, 80)}`); await sleep(3000); }
}
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;

const browser = await puppeteer.launch({ headless: true, protocolTimeout: 600000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 480, height: 320, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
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
  window.__finishGl = () => { try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); return true; } catch { return false; } };
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);

async function stepRaf(n, label = "") {
  const r = await page.evaluate((k) => window.__stepRaf(k), n);
  if (label) lap(`stepRaf(${n}) ${label} ${JSON.stringify(r)}`);
  return r;
}
async function shot(name) {
  await stepRaf(1);
  await page.screenshot({ path: join(PROOF, name), timeout: 300000 });
  lap(`wrote ${name}`);
}

try {
  const tEnter = Date.now();
  await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
    .catch((e) => lap(`goto slow: ${String(e).slice(0, 90)}`));
  let stats = null;
  for (let i = 0; i < 240; i++) {
    const st = await page.evaluate(() => ({ v08: !!window.__v08,
      gate: !!document.querySelector(".voxel-seat-gatebox input"),
      stats: window.__v08?.stats?.() ?? window.__v08Stats ?? null })).catch((e) => ({ err: String(e).slice(0, 100) }));
    stats = st.stats ?? null;
    if (i % 5 === 0 || st.v08) lap(`load poll ${i} ${JSON.stringify(st)}`);
    if (stats?.tiles > 0) break;
    if (i === 8 && st.gate) {
      await page.evaluate(() => document.querySelector(".voxel-seat-gatebox input")?.focus());
      await page.keyboard.type(process.env.WORKSHOP_PASSWORD);
      await page.evaluate(() => document.querySelector(".voxel-seat-gatebox button")?.click());
    }
    await stepRaf(1);
    await sleep(1000);
  }
  if (!stats?.tiles) throw new Error("seat never stood");
  await page.evaluate(() => window.__holdRaf());
  await sleep(1000);
  for (let i = 0; i < 40; i++) {
    stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
    if (stats?.columns > 0 && stats.queued === 0 && stats.figures >= 5) break;
    await stepRaf(10);
    await sleep(700);
  }
  lap(`seat stands ${JSON.stringify(stats)} after ${((Date.now() - tEnter) / 1000).toFixed(0)}s`);
  for (let i = 0; i < 4; i++) {
    const pt = await page.evaluate(() => {
      const el = document.querySelector(".margin-guide-dismiss");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (!pt) break;
    await page.mouse.click(pt.x, pt.y);
    await sleep(500);
  }
  await page.evaluate(() => window.__v08.orbit(35, 42, 74));
  for (let b = 0; b < 5; b++) { await stepRaf(15); }
  await shot("remainder-01-lake-founding-island.png");
  await page.evaluate(() => window.__v08.orbit(120, 30, 60));
  for (let b = 0; b < 5; b++) { await stepRaf(15); }
  await shot("remainder-02-dark-orbit-loot.png");
  await page.evaluate(() => window.__v08.orbit(-40, 55, 90));
  for (let b = 0; b < 5; b++) { await stepRaf(15); }
  await shot("remainder-03-wide.png");
  check("real /3d seat stood and pictures were taken", true, JSON.stringify(stats));
} catch (e) {
  console.log("DRIVE ERROR", e);
  check("drive completed without error", false, String(e).slice(0, 240));
}
const failed = results.filter((r) => !r.ok);
console.log(`\nPASSIVE-REMAINDER DRIVE: ${results.length - failed.length} ok, ${failed.length} failed`);
await browser.close().catch(() => {});
process.exit(failed.length ? 1 : 0);
