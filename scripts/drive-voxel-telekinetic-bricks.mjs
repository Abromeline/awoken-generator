// drive-voxel-telekinetic-bricks — Nigel, 2026-12-14:
// Awokin effect more bricks at once, no delay picking up —
// levitate/pull brick out and telepathically move it;
// bricks at once = 1 per 2 Power (floor, min 1); telepathic
// range by Power (in range: no moving themselves; beyond:
// move closer); clusters flowing, nucleus-orbiting the
// Awokin's focus (the arc midpoint raised, shifted around
// collisions — never the Tender) en route; each brick an
// item creating collision (invisible sphere; Awokin roads
// bend around placed and flying bricks, no phasing);
// more bob to Awokin movement; WASD
// walks the Tender on game open with no click first, and
// typing in an input still types.
// Server phases drive the real tick on a scratch land with
// Nigel's real art; legs/flights are clock-forwarded in DB
// between ticks (named). The browser phase opens the real
// /3d seat (gated-rAF SwiftShader technique, as the
// terraform drive) and pictures the cluster mid-orbit.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-voxel-telekinetic-bricks.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-telekinetic-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39996";
process.env.WORKSHOP_PASSWORD = "telekinetic-drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
const PROOF = join(process.env.HOME, "workspace/voxel-telekinetic-proof-2026-12-14");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d }); lap(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); return !!ok; };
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Telekinetic Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
// the Tender stands aside at (0,2): the focus proof must
// show the orbit's heart is NOT the Tender
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 2), ownerKey);
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
// Mor-Gul-Dunn: 4 parts x Power 3 = Power 12 -> 6 bricks at
// once, range 0.9+0.22*12 = 3.54 tiles. Child of Time:
// 2 parts x Power 2 = Power 4 -> 2 bricks, range 1.78.
const COMPANY = [
  { name: "Mor-Gul-Dunn", q: 0, r: 1, host: "host-mor-gul-dunn.png", pre: "mgd", el: "stone", parts: ["body", "arms", "head", "body"], power: 3 },
  { name: "Child of Time", q: -2, r: 0, host: "host-child-of-time.png", pre: "cot", el: "root", parts: ["body", "head"], power: 2 },
];
for (const [n, c] of COMPANY.entries()) {
  blobs.put(`telekinetic/aw${n}.png`, readFileSync(join(ART, c.host)), "image/png");
  const parts = [];
  for (const [k, cat] of c.parts.entries()) {
    const key = `telekinetic/aw${n}-${cat}-${k}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',?,2,?,?,'image/png',?)")
      .run(`Telekinetic ${n} ${cat} ${k}`, cat, c.power, c.el, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Telekinetic ${n} ${cat} ${k}`, category: cat, rarity: "common", power: c.power, toughness: 2, element: c.el });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Telekinetic Tender',?,?,3800)")
    .run(c.name, c.name, `telekinetic/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  c.placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r, n === 0 ? 'defense' : 'binding').lastInsertRowid);
}
const tick = () => call("passiveLivesTick", {}, token);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
const brickTotal = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const colRow = (tileId, i, j) => db.prepare(
  "SELECT offset_cubes AS offset, bottom_offset AS bottom, terraform_mark AS mark FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
  .get(ownerKey, tileId, i, j) ?? { offset: 0, bottom: 0, mark: null };
const offsets = [[-4, 0], [-2, 0], [0, 0], [2, 0], [4, 0], [0, 3]];
const mineCols = offsets.map(([di, dj]) => ({ tileId: T(1, 0), i: 17 + di, j: dj }));
const raiseCols = offsets.map(([di, dj]) => ({ tileId: T(-1, 0), i: -17 + di, j: dj }));
await call("terraformMark", { mark: "mine", columns: mineCols }, token);
await call("terraformMark", { mark: "raise", columns: raiseCols }, token);

// ── Phase A: in range, stationary, cluster of 6 ──
let t = await tick();
const lifeA = t.lives.find((l) => l.awakenedId === COMPANY[0].id);
lap(`phaseA life ${JSON.stringify(lifeA)} flights=${t.telekineticFlights?.length} bricks=${JSON.stringify(t.bricks)} energy=${energy()}`);
check("Power 12 -> 6 bricks at once (1 per 2 Power)", lifeA?.power === 12 && lifeA?.telekineticBricks === 6,
  `power=${lifeA?.power} bricks=${lifeA?.telekineticBricks} range=${lifeA?.telekineticRange}`);
check("cluster launched at once: 6 bottom bricks in the air", t.telekineticFlights?.length === 6 &&
  t.telekineticFlights.every((f) => f.destKind === "bottom" && f.intent === "raise"),
  `flights=${t.telekineticFlights?.length}`);
check("in range: Awokin does not move itself", lifeA?.phase === "telekinetic" &&
  Math.abs(lifeA.fromQ - lifeA.toQ) < 1e-9 && Math.abs(lifeA.fromR - lifeA.toR) < 1e-9,
  `from=(${lifeA?.fromQ},${lifeA?.fromR}) to=(${lifeA?.toQ},${lifeA?.toR})`);
check("no pickup dwell: every source column already pulled (-1) at launch, stream stagger in the air",
  mineCols.every((c) => colRow(c.tileId, c.i, c.j).offset === -1) &&
  new Set(t.telekineticFlights.map((f) => f.startedAt)).size === 6,
  `offsets=${mineCols.map((c) => colRow(c.tileId, c.i, c.j).offset).join(",")}`);
check("energy: standing price per pair (6 pairs x 2)", energy() === 900 - 12, `energy=${energy()}`);
const totalA = brickTotal();
const flightBrickIds = t.telekineticFlights.map((f) => f.brickId);
// focus orbit: the arc's heart is the Awokin's point of
// attention between start and end — not the Tender (0,2)
{
  const f = t.telekineticFlights[0];
  const world = (pt) => ({ x: pt.q + pt.r / 2, y: Math.sqrt(3) / 2 * pt.r });
  const src = f.waypoints[0], dst = f.waypoints[f.waypoints.length - 1];
  const focus = f.focus;
  const sw = world(src), dw = world(dst), fw = world(focus ?? { q: 99, r: 99 });
  const sep = Math.hypot(dw.x - sw.x, dw.y - sw.y) || 1;
  const proj = ((fw.x - sw.x) * (dw.x - sw.x) + (fw.y - sw.y) * (dw.y - sw.y)) / (sep * sep);
  const perp = Math.abs((fw.x - sw.x) * (dw.y - sw.y) - (fw.y - sw.y) * (dw.x - sw.x)) / sep;
  const tenderDist = Math.hypot(focus.q - 0, focus.r - 2);
  check("focus between start and end (arc midpoint raised), not the Tender",
    !!focus && proj > 0.25 && proj < 0.75 && perp < 0.85 && tenderDist > 1 &&
    focus.z > Math.max(src.z, 1) + 1,
    `focus=(${focus?.q.toFixed(2)},${focus?.r.toFixed(2)},z${focus?.z.toFixed(1)}) proj=${proj.toFixed(2)} perp=${perp.toFixed(2)} tenderDist=${tenderDist.toFixed(2)}`);
  // nucleus sweep: the orbit reach of the road circles the focus
  // road shape (carrier collision, 2026-12-14): start,
  // lifted, source-height, ...orbit, then the proven-clear
  // rim descent (bottom: 5 tail points; top: 3)
  const arcPts = f.waypoints.slice(3, f.destKind === "bottom" ? -5 : -3);
  const radii = arcPts.map((pt) => { const w = world(pt); return Math.hypot(w.x - fw.x, w.y - fw.y); });
  const angles = arcPts.map((pt) => { const w = world(pt); return Math.atan2(w.y - fw.y, w.x - fw.x); });
  let sweep = 0;
  for (let k = 1; k < angles.length; k++) {
    let d = angles[k] - angles[k - 1];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    sweep += d;
  }
  check("nucleus rotation: road sweeps around the focus (sweep > 2.4 rad, one orbit radius)",
    Math.abs(sweep) > 2.4 && Math.max(...radii) / Math.min(...radii) < 1.35 &&
    f.waypoints.some((pt) => pt.z < 0),
    `sweep=${sweep.toFixed(2)} radii=${radii.map((r) => r.toFixed(2)).join(",")} underZ=${Math.min(...f.waypoints.map((pt) => pt.z)).toFixed(1)}`);
  check("every flight carries its focus and collision sphere",
    t.telekineticFlights.every((x) => x.focus && x.sphereRadius === 0.14),
    `foci=${t.telekineticFlights.map((x) => `(${x.focus.q.toFixed(2)},${x.focus.r.toFixed(2)})`).join(" ")}`);
}
// clock-forward bottoms -> tops stream
db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
t = await tick();
lap(`phaseA2 flights=${JSON.stringify(t.telekineticFlights?.map((f) => [f.destKind, f.brickId]))} bricks=${JSON.stringify(t.bricks)}`);
check("bottoms landed underneath (+1 bottom each), tops stream launched (6, never more in air)",
  raiseCols.every((c) => colRow(c.tileId, c.i, c.j).bottom === 1) &&
  t.telekineticFlights?.length === 6 && t.telekineticFlights.every((f) => f.destKind === "top"));
check("bottom brick entities are the same ids, now placed underneath",
  flightBrickIds.every((id) => { const r = db.prepare("SELECT state, side FROM brick_entities WHERE id=?").get(id); return r.state === "placed" && r.side === "bottom"; }));
db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
t = await tick();
check("tops landed (+1 offset each), marks cleared, source columns -2",
  raiseCols.every((c) => { const r = colRow(c.tileId, c.i, c.j); return r.offset === 1 && !r.mark; }) &&
  mineCols.every((c) => { const r = colRow(c.tileId, c.i, c.j); return r.offset === -2 && !r.mark; }),
  `raise=${raiseCols.map((c) => colRow(c.tileId, c.i, c.j).offset).join(",")} mine=${mineCols.map((c) => colRow(c.tileId, c.i, c.j).offset).join(",")}`);
check("brick count conserved through cluster (none conjured, none lost)", brickTotal() === totalA,
  `${totalA} -> ${brickTotal()}`);

// ── Phase B: out of range, move closer first ──
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE territory_column_state SET terraform_mark=NULL WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE field_placements SET stance='binding' WHERE id=?").run(COMPANY[0].placementId);
db.prepare("UPDATE field_placements SET stance='defense' WHERE id=?").run(COMPANY[1].placementId);
db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
const mineFar = [{ tileId: T(2, 0), i: 34, j: 0 }, { tileId: T(2, 0), i: 32, j: 0 }];
const raiseFar = [{ tileId: T(2, -1), i: 34, j: -17 }, { tileId: T(2, -1), i: 32, j: -17 }];
await call("terraformMark", { mark: "mine", columns: mineFar }, token);
await call("terraformMark", { mark: "raise", columns: raiseFar }, token);
t = await tick();
const lifeB = t.lives.find((l) => l.awakenedId === COMPANY[1].id);
lap(`phaseB life ${JSON.stringify(lifeB)} flights=${t.telekineticFlights?.length} energy=${energy()}`);
check("out of range: moves closer first, no bricks yet, no energy spent",
  lifeB?.phase === "toRange" && (t.telekineticFlights?.length ?? 0) === 0 && energy() === 900,
  `phase=${lifeB?.phase} from=(${lifeB?.fromQ},${lifeB?.fromR}) to=(${lifeB?.toQ?.toFixed(2)},${lifeB?.toR?.toFixed(2)}) range=${lifeB?.telekineticRange}`);
check("Power 4 -> 2 bricks at once", lifeB?.power === 4 && lifeB?.telekineticBricks === 2);
db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
t = await tick();
const lifeB2 = t.lives.find((l) => l.awakenedId === COMPANY[1].id);
lap(`phaseB2 life ${JSON.stringify(lifeB2)} flights=${t.telekineticFlights?.length} energy=${energy()}`);
check("arrived in range: cluster of 2 launches, energy spent only now (2 pairs x 2)",
  lifeB2?.phase === "telekinetic" && t.telekineticFlights?.length === 2 && energy() === 900 - 4);

// ── Phase D: brick collision spheres bend the road ──
// A tall placed column at (0,-4/17) and another hand's
// flying brick at (0,-0.5) stand on Child of Time's road
// to range; the stored road must bend (via) and clear both.
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE territory_column_state SET terraform_mark=NULL WHERE owner_key=?").run(ownerKey);
db.prepare(`INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes)
  VALUES (?,?,0,-4,8) ON CONFLICT(owner_key,tile_id,col_i,col_j)
  DO UPDATE SET offset_cubes=8`).run(ownerKey, T(0, 0));
{
  const anyBrick = db.prepare("SELECT id FROM brick_entities WHERE owner_key=? LIMIT 1").get(ownerKey).id;
  const tNow = Date.now();
  db.prepare(`INSERT INTO telekinetic_flights
    (owner_key,placement_id,awakened_id,brick_id,intent,dest_kind,seq,
     source_tile_id,source_i,source_j,target_tile_id,target_i,target_j,
     waypoints,placer_power,started_at,ends_at,created_at,focus_q,focus_r,focus_z)
    VALUES (?,?,?,?,?,'bottom',0,?,?,?,?,?,?,?,12,?,?,?,0,-0.5,3.4)`)
    .run(ownerKey, COMPANY[0].placementId, COMPANY[0].id, anyBrick, "raise",
      T(2, 0), 34, 0, T(2, -1), 34, -17,
      JSON.stringify([{ q: -0.5, r: -0.5, z: 3.4 }, { q: 0.5, r: -0.5, z: 3.4 }]),
      tNow - 300000, tNow + 300000, tNow);
}
await call("terraformMark", { mark: "mine", columns: mineFar }, token);
await call("terraformMark", { mark: "raise", columns: raiseFar }, token);
t = await tick();
const lifeD = t.lives.find((l) => l.awakenedId === COMPANY[1].id);
lap(`phaseD life ${JSON.stringify(lifeD)}`);
{
  const R = 0.14, ZS = 0.11;
  const obstacles = [
    ...[3.5, 5.5, 7.5, 9.5].map((z) => ({ q: 0, r: -4 / 17, z })), // placed stack
    { q: 0, r: -0.5, z: 3.4 }, // flying brick
  ];
  const clearance = (pts) => {
    let worst = Infinity;
    for (let k = 1; k < pts.length; k++)
      for (let u = 0; u <= 40; u++) {
        const a = pts[k - 1], b = pts[k], f2 = u / 40;
        const pt = { q: a.q + (b.q - a.q) * f2, r: a.r + (b.r - a.r) * f2, z: a.z + (b.z - a.z) * f2 };
        for (const o of obstacles)
          worst = Math.min(worst, Math.hypot(pt.q - o.q, pt.r - o.r, (pt.z - o.z) * ZS));
      }
    return worst;
  };
  const from = { q: lifeD.fromQ, r: lifeD.fromR, z: lifeD.fromZ };
  const to = { q: lifeD.toQ, r: lifeD.toR, z: lifeD.toZ };
  const via = lifeD.viaQ != null ? { q: lifeD.viaQ, r: lifeD.viaR, z: lifeD.viaZ } : null;
  // carrier collision (2026-12-14): a road through the tall
  // column's mass bends over it as stored waypoints, which
  // clears the brick spheres by height; a straight-clear
  // road still bends by via. Either stored road must clear.
  const road = lifeD.waypoints?.length >= 2 ? lifeD.waypoints
    : via ? [from, via, to] : null;
  const straightClear = clearance([from, to]);
  const bentClear = road ? clearance(road) : 0;
  check("brick spheres: straight road would phase through, stored road bends and clears",
    lifeD?.phase === "toRange" && !!road && straightClear < R && bentClear >= R - 0.02,
    `via=${JSON.stringify(via)} roadPts=${road?.length ?? 0} straightClear=${straightClear.toFixed(3)} bentClear=${bentClear.toFixed(3)} R=${R}`);
}
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE territory_column_state SET offset_cubes=0 WHERE owner_key=? AND tile_id=? AND col_i=0 AND col_j=-4")
  .run(ownerKey, T(0, 0));

if (process.env.TELEKINETIC_SERVER_ONLY) {
  const failed = results.filter((r) => !r.ok);
  lap(`SERVER-ONLY DONE ${results.length - failed.length}/${results.length} pass`);
  process.exit(failed.length ? 1 : 0);
}
// ── Phase C: browser seat — cluster picture, bob, WASD ──
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE territory_column_state SET terraform_mark=NULL WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE field_placements SET stance='defense' WHERE id=?").run(COMPANY[0].placementId);
db.prepare("UPDATE field_placements SET stance='binding' WHERE id=?").run(COMPANY[1].placementId);
db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
const mineC = offsets.map(([di, dj]) => ({ tileId: T(1, 0), i: 17 + di, j: dj + 5 }));
const raiseC = offsets.map(([di, dj]) => ({ tileId: T(-1, 0), i: -17 + di, j: dj + 5 }));
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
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
  localStorage.setItem("awoken-tender-token", tok);
  if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
const stepRaf = async (n) => page.evaluate((k) => window.__stepRaf(k), n);
const stats = () => page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => lap(`goto slow: ${String(e).slice(0, 90)}`));
let st = null;
for (let i = 0; i < 240; i++) {
  st = await stats();
  if (st?.tiles > 0) break;
  await stepRaf(2).catch(() => {});
  await sleep(1000);
}
check("3d seat stands", !!st?.tiles, JSON.stringify(st)?.slice(0, 160));
for (let i = 0; i < 40; i++) {
  st = await stats();
  if (st?.columns > 0 && st.queued === 0) break;
  await stepRaf(10); await sleep(700);
}
lap(`seat stats ${JSON.stringify(st)?.slice(0, 300)}`);
// WASD with NO click first: focus must already be the game
const focusState = await page.evaluate(() => ({
  active: document.activeElement?.className ?? document.activeElement?.tagName,
  isVoxel: document.activeElement?.classList?.contains("voxel-land-3d") ?? false,
}));
const tenderBefore = (await stats())?.glideList?.find((g) => g.k === "tender")?.cur;
await page.keyboard.down("w");
await sleep(2500);
await stepRaf(20);
await page.keyboard.up("w");
await sleep(300);
await stepRaf(10);
const tenderAfter = (await stats())?.glideList?.find((g) => g.k === "tender")?.cur;
check("WASD on game open, no click first: game holds focus and Tender moves",
  focusState.isVoxel && tenderBefore && tenderAfter &&
  Math.hypot(tenderAfter[0] - tenderBefore[0], tenderAfter[1] - tenderBefore[1]) > 0.05,
  `active=${focusState.active} tender ${JSON.stringify(tenderBefore)} -> ${JSON.stringify(tenderAfter)}`);
// typing in an input still types, Tender does not walk
await sleep(3000); await stepRaf(20); await sleep(1000); await stepRaf(10);
const tenderBeforeType = (await stats())?.glideList?.find((g) => g.k === "tender")?.cur;
await page.evaluate(() => {
  const input = document.createElement("input");
  input.id = "drive-chat-input";
  input.style.cssText = "position:fixed;left:8px;top:8px;z-index:9999";
  document.body.appendChild(input);
  input.focus();
});
await page.keyboard.type("www");
await sleep(1200);
await stepRaf(10);
const typed = await page.evaluate(() => document.getElementById("drive-chat-input")?.value);
const strideWhileTyping = (await stats())?.tenderStride ?? null;
check("typing in an input types (keys not stolen), no stride spoken",
  typed === "www" && !strideWhileTyping,
  `typed=${typed} stride=${JSON.stringify(strideWhileTyping)} (glide lag under gated rAF is not the measure)`);
await page.evaluate(() => document.getElementById("drive-chat-input")?.remove());
// cluster picture: camera first, marks laid only now (the
// seat load must not spend the work before the picture)
await page.evaluate(() => window.__v08.orbit(35, 42, 14));
for (let i = 0; i < 6; i++) await stepRaf(10);
db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
await call("terraformMark", { mark: "mine", columns: mineC }, token);
await call("terraformMark", { mark: "raise", columns: raiseC }, token);
let shotStats = null;
for (let i = 0; i < 90; i++) {
  shotStats = await stats();
  if ((shotStats?.telekineticBricksVisible ?? 0) >= 4 &&
      shotStats.telekineticBrickMeasure.some((m) => Math.hypot(m.x, m.y) > 2)) break;
  await stepRaf(2);
  await sleep(500);
}
lap(`cluster stats ${JSON.stringify(shotStats)?.slice(0, 500)}`);
check("cluster of true bricks visible in the seat, none spinning",
  (shotStats?.telekineticBricksVisible ?? 0) >= 4 &&
  shotStats.telekineticBrickMeasure.every((m) => m.rotZ === 0 &&
    Math.abs(m.w - m.prismR * Math.sqrt(3)) < 0.05 && Math.abs(m.h - m.hexH) < 0.05),
  JSON.stringify(shotStats?.telekineticBrickMeasure?.slice(0, 3)));
check("seat: cluster orbits the focus (not the Tender at 0,2), spheres standing",
  (shotStats?.telekineticFocus?.length ?? 0) >= 4 &&
  shotStats.telekineticFocus.every((x) => x.focus && Math.hypot(x.focus.q, x.focus.r - 2) > 1 &&
    x.sphereRadius === 0.14) &&
  shotStats?.brickCollision?.flyingSpheres >= 4 &&
  shotStats?.brickCollision?.sphereRadiusTiles === 0.14,
  JSON.stringify({ focus: shotStats?.telekineticFocus?.slice(0, 2), collision: shotStats?.brickCollision }));
check("Awokin bob stands in the seat (travel 0.55 / hover 0.22)",
  shotStats?.awokinBob?.travel === 0.55 && shotStats?.awokinBob?.hover === 0.22,
  JSON.stringify(shotStats?.awokinBob));
await stepRaf(2);
await page.screenshot({ path: join(PROOF, "telekinetic-focus-orbit.png"), timeout: 180000 });
lap("wrote telekinetic-focus-orbit.png");
await sleep(3000);
await stepRaf(2);
await page.screenshot({ path: join(PROOF, "telekinetic-focus-orbit-2.png"), timeout: 180000 });
lap("wrote telekinetic-focus-orbit-2.png");
await browser.close().catch(() => {});
const failed = results.filter((r) => !r.ok);
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
lap(`DONE ${results.length - failed.length}/${results.length} pass; proof in ${PROOF}`);
process.exit(failed.length ? 1 : 0);
